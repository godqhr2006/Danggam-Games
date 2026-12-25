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

  const HUE = ['#ff9aa8', '#ffb877', '#ffe06b', '#a8e08a', '#8fd6f0', '#b9b0f5', '#f3a9e0'];
  const LAND = [['#c3e59a', '#b3d988', '#8cc56c'], ['#cfe6a0', '#bfd98c', '#a0bf66'], ['#b5e3b4', '#a3d7a4', '#74bd86'], ['#d9e39a', '#cad786', '#aabb5e']];
  const land = lv => LAND[Math.floor((lv - 1) / 2) % LAND.length];

  /* ---------- 들판과 하늘. sun: 남은 해 0~1, line: 땅이 시작되는 높이 ---------- */
  function field(l, t, r, b, lv, sun, line, time) {
    const S = land(lv);
    const g = ctx.createLinearGradient(0, line - 220, 0, line), low = sun < 0.35;
    g.addColorStop(0, low ? '#a99be0' : '#9bdcf5'); g.addColorStop(1, low ? '#ffc39a' : '#e6f8ff');
    ctx.fillStyle = g; ctx.fillRect(l, t, r - l, line + 10 - t);
    const y = line + 14 - sun * 78;
    dot(240, y, 36, 'rgba(255,240,170,.5)');
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + time * 0.3; stroke([[240 + Math.cos(a) * 31, y + Math.sin(a) * 31], [240 + Math.cos(a) * 38, y + Math.sin(a) * 38]], 4, low ? '#ff9d5c' : '#ffc93c'); }
    oval(240, y, 24, 24, low ? '#ffb27a' : '#ffe06b', 4, 3);
    if (sun > 0.35) { [[-8], [8]].forEach(([q]) => dot(240 + q, y - 3, 3, INK)); stroke([[235, y + 6], [240, y + 9], [245, y + 6]], 3); } else { [-8, 8].forEach(q => stroke([[240 + q - 4, y - 2], [240 + q, y + 1], [240 + q + 4, y - 2]], 3)); }
    ctx.beginPath(); ctx.moveTo(l, b); ctx.lineTo(l, line);
    for (let x = l; x <= r + 30; x += 30) ctx.lineTo(x, line + Math.sin(x * 0.018) * 7);
    ctx.lineTo(r + 30, b); ctx.closePath(); paint(S[0], 4);
    ctx.save(); ctx.beginPath(); ctx.rect(l, line + 16, r - l, b - line); ctx.clip();
    ctx.beginPath(); // 풀은 한 번에 긋는다
    for (let j = 0, y0 = line + 26; y0 < b; y0 += 44, j++) for (let x = Math.floor(l / 74) * 74 + (j % 2) * 37; x < r; x += 74) { const q = x + Math.sin(x * 3.1 + j * 7) * 12; ctx.moveTo(q - 6, y0); ctx.lineTo(q - 3, y0 + 7); ctx.lineTo(q, y0 - 2); ctx.lineTo(q + 3, y0 + 7); ctx.lineTo(q + 6, y0); }
    ctx.lineWidth = 3; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = S[2]; ctx.stroke();
    ctx.restore();
  }
  // 해가 질수록 화면을 물들인다
  function dusk(l, t, r, b, sun) {
    const a = Math.max(0, 0.4 - sun);
    if (a) { ctx.fillStyle = sun < 0.12 ? `rgba(110,80,170,${0.12 + a * 0.5})` : `rgba(255,140,70,${a * 0.55})`; ctx.fillRect(l, t, r - l, b - t); }
  }

  /* ---------- 정원 칸 (s: 한 칸 크기) ---------- */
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
  function bush0(x, y, s, seed) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 70, s / 70);
    dot(0, 22, 26, 'rgba(70,90,40,.22)', 7);
    if (seed % 5 === 3) { oval(0, 6, 24, 18, '#d5cfc6', 4, seed); dot(-8, -1, 6, 'rgba(255,255,255,.7)', 4); } else {
      smooth([[-28, 16], [-30, -4], [-16, -10], [-10, -27], [8, -26], [16, -11], [30, -5], [28, 16], [10, 23], [-10, 23]]); paint('#7fc070', 4);
      dot(-9, -8, 7, 'rgba(255,255,255,.35)', 5); if (seed % 3 === 0) [[8, 2], [-13, 8], [14, -9]].forEach(p => dot(p[0], p[1], 3.6, '#ff8a80'));
    }
    ctx.restore();
  }
  function plot0(x, y, s, done) { roundBox(x - s / 2 + 2, y - s / 2 + 2, s - 4, s - 4, s * 0.2, done ? '#a6dc80' : '#e0b587', 3.4); if (!done) { dot(x - s * 0.24, y + s * 0.26, 2.4, '#b98a5e'); dot(x + s * 0.27, y - s * 0.2, 2.4, '#b98a5e'); } }
  function sprout0(x, y, s) { ctx.save(); ctx.translate(x, y); ctx.scale(s / 70, s / 70); stroke([[0, 10], [0, -1]], 4, '#6aa84f'); oval(-7, -5, 7, 4.5, '#9ad87a', 3, 1); oval(7, -5, 7, 4.5, '#9ad87a', 3, 2); ctx.restore(); }
  // 두 번 밟는 봉오리. half: 한 번 밟은 상태
  function bud0(x, y, s, half) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 70, s / 70); 
    stroke([[0, 25], [0, 8]], 5, '#6aa84f');
    const w = half ? 24 : 17;
    smooth([[0, -28], [w, -14], [w - 2, 8], [0, 15], [2 - w, 8], [-w, -14]]); paint(half ? '#ffb3cd' : '#ff8fb4', 4);
    if (half) stroke([[-12, -19], [0, 2], [12, -19]], 3.4); else stroke([[0, -24], [-3, -8], [2, 6]], 3.4);
    [-1, 1].forEach(d => { oval(d * 13, 15, 10, 6, '#8ccf6c', 3.4, d + 2); });
    for (let i = 0; i < (half ? 1 : 2); i++) dot(half ? 0 : -8 + i * 16, 27, 4.5, INK), dot(half ? 0 : -8 + i * 16, 27, 2.6, '#fff27a');
    ctx.restore();
  }
  // grow: 피어난 정도, pop: 찌그러짐
  function flower0(x, y, s, i) {
    const kind = Math.floor(i / 7) % 3, c = HUE[i % 7], n = [5, 6, 8][kind], r = [10, 8.5, 6.5][kind], q = [11, 12, 13][kind];
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 70, s / 70);
    for (let k = 0; k < n; k++) { const a = k / n * TAU + 0.3; oval(Math.cos(a) * q, Math.sin(a) * q, r, r, c, 3.2, k + 1); }
    for (let k = 0; k < n; k++) { const a = k / n * TAU + 0.3; dot(Math.cos(a) * q * 0.72, Math.sin(a) * q * 0.72, r * 0.8, c); }
    oval(0, 0, 7.5, 7.5, kind === 1 ? '#fff6e2' : '#ffd95a', 3.2, 2);
    ctx.restore();
  }
  function hole(x, y, s, t, up = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 70, s / 70);
    oval(0, 11, 27, 15, '#c08f5f', 4, 2); oval(0, 9, 19, 9, '#5a4038', 3, 1);
    if (up) {
      ctx.beginPath(); ctx.rect(-30, -40, 60, 50); ctx.clip();
      const q = Math.max(-0.2, Math.sin(t * 1.6)) * 5;
      oval(0, 6 - q, 14, 17, '#8d7a86', 4, 3); dot(-5, 0 - q, 2.4, INK); dot(5, 0 - q, 2.4, INK); oval(0, 5 - q, 5, 3.6, '#ff9fb0', 2.4, 1);
    }
    ctx.restore();
  }
  function arrow0(x, y, s, dir, big) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 70, s / 70); ctx.rotate((dir - 1) * Math.PI / 2);
    if (big) poly([[-20, -8], [2, -8], [2, -21], [25, 0], [2, 21], [2, 8], [-20, 8]], '#ffb52e', 4, 2); else poly([[25, -11], [38, 0], [25, 11]], '#ffb52e', 3.4, 2);
    ctx.restore();
  }
  function bone(x, y, s, t = 0) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 70, s / 70); ctx.rotate(-0.5 + Math.sin(t * 4) * 0.12);
    ctx.beginPath(); ctx.moveTo(-10, -5); ctx.lineTo(10, -5); ctx.arc(16, -7, 7, 2.6, 0.9); ctx.arc(16, 7, 7, -0.9, -2.6); ctx.lineTo(-10, 5); ctx.arc(-16, 7, 7, -0.5, -2.2 + TAU); ctx.arc(-16, -7, 7, 2.2, 0.5); ctx.closePath(); paint('#fffdf0', 4);
    ctx.restore();
  }
  function gate0(x, y, s, open) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 70, s / 70);
    if (open) { [-1, 1].forEach(d => roundBox(d * 25 - 5, -26, 10, 52, 4, '#d99a5b', 3.4)); ctx.restore(); return; }
    [-22, -7.5, 7, 21.5].forEach((q, i) => { ctx.beginPath(); ctx.moveTo(q - 6, 25); ctx.lineTo(q - 6, -20); ctx.lineTo(q, -28); ctx.lineTo(q + 6, -20); ctx.lineTo(q + 6, 25); ctx.closePath(); paint(i % 2 ? '#f0b06c' : '#e2a05c', 3.4); });
    roundBox(-29, -7, 58, 13, 5, '#d18c4d', 3.4); oval(0, 0, 17, 15, '#fff27a', 3.4, 3); ctx.restore(); bone(x, y, s * 0.55);
  }

  const bush = (x, y, s, seed) => sprite('bush' + seed % 15, x, y, s, (a, b, q) => bush0(a, b, q, seed));
  const plot = (x, y, s, done) => sprite('plot' + !!done, x, y, s, (a, b, q) => plot0(a, b, q, done));
  const sprout = (x, y, s) => sprite('sprout', x, y, s, sprout0);
  const bud = (x, y, s, half, t) => sprite('bud' + half, x, y, s, (a, b, q) => bud0(a, b, q, half), Math.sin(t * 3) * 0.05);
  const flower = (x, y, s, i, grow = 1, t = 0) => sprite('flower' + i % 21, x, y, s, (a, b, q) => flower0(a, b, q, i % 21), Math.sin(t * 2 + i) * 0.1, grow);
  const arrow = (x, y, s, dir, big) => sprite('arrow' + dir + big, x, y, s, (a, b, q) => arrow0(a, b, q, dir, big));
  const gate = (x, y, s, open) => sprite('gate' + open, x, y, s, (a, b, q) => gate0(a, b, q, open));

  // 강아지. mood: idle | joy | cry | sleep, hop: 뛰어오른 높이, look: 보는 쪽 -1~1
  function dog(x, y, { size = 1, mood = 'idle', t = 0, hop = 0, look = 0, tilt = 0 } = {}) {
    ctx.save(); ctx.translate(x, y); ctx.scale(size, size);
    dot(0, 25, 24 - hop * 0.3, 'rgba(60,45,30,.28)', 7);
    ctx.translate(0, -hop); ctx.rotate(tilt);
    const wag = Math.sin(t * (mood === 'joy' ? 22 : 10)) * 0.5, C = '#f2a65a', W = '#fffaf0';
    ctx.save(); ctx.translate(16, 14); ctx.rotate(wag); oval(7, -7, 7, 9, C, 3.6, 5); ctx.restore();
    oval(0, 13, 19, 14, C, 4, 4); dot(0, 17, 10, W, 8);
    [-10, 10].forEach(q => oval(q, 25, 6.5, 5, W, 3.6, q));
    const flap = hop * 0.012;
    [-1, 1].forEach(d => { ctx.save(); ctx.translate(d * 15, -22); ctx.rotate(d * (0.32 + flap)); poly([[-9, 6], [0, -19], [9, 6]], C, 4, d + 3); poly([[-4, 4], [0, -9], [4, 4]], '#ffc9b8', 0, d + 3); ctx.restore(); });
    oval(0, -8, 27, 22, C, 4, 2);
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, -8, 25, 20, 0, 0, TAU); ctx.clip(); dot(look * 3, 4, 17, W, 13); dot(look * 3, -18, 5.5, W, 14); ctx.restore();
    const m = look * 4;
    [-1, 1].forEach(d => {
      const q = d * 12 + m;
      if (mood === 'joy') stroke([[q - 5, -9], [q, -14], [q + 5, -9]], 3.8); else if (mood === 'sleep') stroke([[q - 5, -11], [q, -8], [q + 5, -11]], 3.8); else if (mood === 'cry') { stroke([[q - 5, -13], [q + 4, -9]].map(p => [d > 0 ? 2 * q - p[0] : p[0], p[1]]).map(p => p), 3.8); oval(q + d * 3, -2 + (t * 18 % 9), 3, 4.6, '#8fd3f5', 2); } else dot(q, -11, 4.4, INK, 5.4);
      dot(d * 20 + m * 0.6, -1, 4.6, 'rgba(255,110,120,.5)', 3.4);
    });
    oval(m, -3, 5, 3.8, INK, 0, 1);
    if (mood === 'joy') { ctx.beginPath(); ctx.moveTo(m - 6, 3); ctx.quadraticCurveTo(m, 17, m + 6, 3); ctx.closePath(); paint('#ff8a92', 3); } else stroke([[m - 6, 3], [m - 3, 6], [m, 3], [m + 3, 6], [m + 6, 3]], 3);
    ctx.restore();
  }
  function butterfly(x, y, t, size = 1) {
    ctx.save(); ctx.translate(x, y + Math.sin(t * 5) * 4); ctx.scale(size, size); ctx.rotate(Math.sin(t * 2.3) * 0.15);
    const f = 0.45 + Math.abs(Math.sin(t * 11)) * 0.55;
    [-1, 1].forEach(d => { ctx.save(); ctx.scale(d * f, 1); oval(14, -8, 13, 12, '#8fc8ff', 4, 2); oval(11, 9, 9, 8, '#c5b5ff', 4, 3); dot(15, -9, 5, '#fff'); ctx.restore(); });
    oval(0, 0, 4, 12, '#ffe06b', 3.4, 1); stroke([[-1, -11], [-6, -19]], 3); stroke([[1, -11], [6, -19]], 3);
    ctx.restore();
  }

  window.Draw = {
    HUE,
    begin(c, t, ratio = 2) { ctx = c; boil = Math.floor(t * 7); dpr = ratio; },
    paint, oval, poly, stroke, text, roundBox, heart, star, dot, field, dusk, bush, plot, sprout, bud, flower, hole, arrow, bone, gate, dog, butterfly,
  };
})();
