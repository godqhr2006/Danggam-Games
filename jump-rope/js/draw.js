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
  const eyes = (y, d = 8, s = 1) => { for (const q of [-1, 1]) { dot(q * d, y, 3.2 * s, INK, 4.2 * s); dot(q * d + 1, y - 1.6, 1.2 * s, '#fff'); dot(q * (d + 6), y + 6, 3.6, 'rgba(255,100,115,.5)', 2.6); } };
  const smile = y => stroke([[-4, y], [-2, y + 2.4], [0, y], [2, y + 2.4], [4, y]], 2.6);
  const ART = {
    squirrel() { smooth([[10, 16], [27, 14], [33, -8], [24, -26], [10, -22], [14, -8]]); paint('#d98548', 3.6); stroke([[17, 9], [24, -4], [19, -17]], 3, '#f3b27c'); oval(0, 11, 14, 12, '#e79a5a', 3.6, 1); dot(0, 14, 8, '#fff2dc', 7); for (const d of [-1, 1]) poly([[d * 14, -13], [d * 15, -31], [d * 4, -20]], '#e79a5a', 3.6, d + 2); oval(0, -7, 19, 16, '#e79a5a', 3.6, 2); dot(0, 0, 10, '#fff2dc', 7); eyes(-9); dot(0, -3, 2.4, INK, 1.8); smile(0); },
    rabbit() { for (const d of [-1, 1]) { oval(d * 8, -27, 6, 14, '#fff', 3.6, d + 2); dot(d * 8, -26, 2.6, '#ffc0cb', 9); } oval(0, 12, 14, 11, '#fff', 3.6, 1); oval(0, -5, 19, 16, '#fff', 3.6, 2); for (const q of [-1, 1]) { stroke([[q * 8 - 4, -8], [q * 8, -5], [q * 8 + 4, -8]], 3.2); dot(q * 14, -1, 3.8, 'rgba(255,100,115,.5)', 2.8); } dot(0, -2, 2.4, '#ff8a92', 1.8); smile(1); },
    bear() { for (const d of [-1, 1]) { oval(d * 17, -23, 8, 8, '#93664b', 3.6, d + 2); dot(d * 17, -23, 4, '#d9a587'); } oval(0, 9, 25, 18, '#a87556', 3.6, 1); oval(0, -7, 24, 20, '#a87556', 3.6, 2); dot(0, 1, 11, '#ecc9a5', 8); for (const q of [-1, 1]) { dot(q * 9, -8, 3, INK, 3.8); } dot(0, -2, 4.4, INK, 3.2); smile(4); for (const q of [-1, 1]) dot(q * 16, -1, 3.6, 'rgba(255,100,115,.5)', 2.6); },
    frog() { oval(0, 11, 17, 11, '#8fd07a', 3.6, 1); for (const q of [-1, 1]) oval(q * 15, 17, 8, 4.5, '#7cc068', 3.2, q + 2); for (const q of [-1, 1]) oval(q * 11, -19, 8, 8, '#8fd07a', 3.6, q + 3); oval(0, -5, 21, 15, '#8fd07a', 3.6, 2); for (const q of [-1, 1]) { dot(q * 11, -19, 5.4, '#fff'); dot(q * 11, -19, 3.2, INK, 3.8); dot(q * 11 + 1, -21, 1.2, '#fff'); dot(q * 15, -2, 3.6, 'rgba(255,100,115,.5)', 2.6); } stroke([[-8, 0], [-4, 3], [0, 4], [4, 3], [8, 0]], 2.8); dot(0, 13, 9, '#e4f6d3', 6); },
    turtle() { for (const q of [-1, 1]) oval(q * 14, 16, 7, 5, '#a8d8a0', 3.2, q + 2); oval(0, 4, 24, 16, '#c98d5a', 3.6, 1); stroke([[-10, 12], [-8, 0], [0, -6], [8, 0], [10, 12]], 2.8, '#9a643c'); oval(0, -14, 15, 13, '#a8d8a0', 3.6, 2); for (const q of [-1, 1]) { stroke([[q * 6 - 3, -16], [q * 6, -14.6], [q * 6 + 3, -16]], 3); dot(q * 10, -10, 3, 'rgba(255,100,115,.5)', 2.2); } smile(-9); },
    cat() { oval(0, 14, 14, 14, '#ffd9a0', 3.6, 1); for (const q of [-1, 1]) poly([[q * 18, -10], [q * 17, -29], [q * 4, -20]], '#ffd9a0', 3.6, q + 2); oval(0, -6, 20, 16, '#ffd9a0', 3.6, 2); stroke([[0, -21], [0, -15]], 3, '#e59b4c'); for (const q of [-1, 1]) stroke([[q * 7, -21], [q * 6, -16]], 3, '#e59b4c'); eyes(-7); smile(0); },
    dog() { oval(0, 14, 14, 14, '#fff', 3.6, 1); oval(0, -6, 20, 16, '#fff', 3.6, 2); for (const q of [-1, 1]) { ctx.save(); ctx.translate(q * 18, -9); ctx.rotate(q * -0.25); oval(0, 0, 6.5, 13, '#b98a6a', 3.4, q + 2); ctx.restore(); } eyes(-8); dot(0, -2, 3, INK, 2.2); smile(2); },
  };
  // 동물 그림. size: 1이면 62px 칸
  const pic = (name, x, y, size = 1, rot = 0, sx = 1, sy = 1) => { ctx.save(); ctx.translate(x, y); ctx.scale(sx, sy); sprite(name, 0, 0, 62 * size, (a, b, s) => { ctx.save(); ctx.scale(s / 62, s / 62); ART[name](); ctx.restore(); }, rot); ctx.restore(); };
  const SIZE = { rabbit: 1.05, frog: 1.05, squirrel: 1.05, bear: 1.3, turtle: 1.05 };

  const SKY = [['#cfeaf7', '#bfe3a4', '#efd9a8'], ['#ffe3cf', '#d9d58e', '#f0cfa0'], ['#d9d3f5', '#a9d3b0', '#e8d4bc'], ['#bfe7e2', '#a7d58c', '#f3dfae']];
  function field(l, t, r, b, lv, time) {
    const S = SKY[Math.floor((lv - 1) / 3) % SKY.length];
    ctx.fillStyle = S[0]; ctx.fillRect(l, t, r - l, b - t);
    for (let i = 0; i < 4; i++) { const w = r - l + 200, x = l - 100 + (i * 260 + time * (6 + i * 2)) % w, y = 70 + (i * 83) % 150; ctx.beginPath(); ctx.arc(x - 26, y, 17, 0, TAU); ctx.arc(x, y - 9, 25, 0, TAU); ctx.arc(x + 27, y, 18, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fill(); }
    ctx.beginPath(); ctx.moveTo(l, b); for (let x = l; x <= r + 20; x += 20) ctx.lineTo(x, 385 + Math.sin(x / 95) * 16 + Math.sin(x / 41) * 5); ctx.lineTo(r + 20, b); ctx.closePath(); ctx.fillStyle = S[1]; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(240, 486, 236, 52, 0, 0, TAU); ctx.fillStyle = S[2]; ctx.fill(); ctx.stroke();
  }

  // 줄: ang 0이면 머리 위, PI면 발밑
  function rope(x0, x1, y, top, low, ang, color = '#ff8a92') {
    const m = (top + low) / 2 - Math.cos(ang) * (low - top) / 2, c = (m - y) / 0.75 + y, p = [];
    for (let i = 0; i <= 16; i++) { const u = i / 16, v = 1 - u; p.push([v * v * v * x0 + 3 * v * v * u * (x0 + 40) + 3 * v * u * u * (x1 - 40) + u * u * u * x1, (v * v * v + u * u * u) * y + 3 * v * u * c]); }
    stroke(p, 10); stroke(p, 5, color);
  }
  function jumper(kind, x, y, up, { len = 0, ok = false, down = false, t = 0, sq = 0 } = {}) {
    const s = SIZE[kind], foot = 21 * s;
    dot(x, y + 2, (24 - Math.min(10, up * 0.1)) * s, ok ? 'rgba(255,214,60,.95)' : 'rgba(80,55,40,.28)', 7);
    if (down) { pic(kind, x, y - 16, s, 1.35); for (let i = 0; i < 3; i++) star(x + Math.cos(t * 5 + i * 2.1) * 26, y - 46 + Math.sin(t * 5 + i * 2.1) * 7, 7, '#ffd95a', 2.4); return; }
    const k = up > 0 ? 0.07 : -sq; pic(kind, x, y - foot * (1 + k) - up, s, 0, 1 - k, 1 + k);
  }

  window.Draw = {
    begin(c, t, ratio = 2) { ctx = c; boil = Math.floor(t * 7); dpr = ratio; },
    paint, oval, poly, stroke, text, roundBox, heart, star, dot, field, rope, pic, jumper,
  };
})();
