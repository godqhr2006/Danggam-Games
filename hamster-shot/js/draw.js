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


  /* ---------- 간식 창고 ---------- */
  const ROOM = [['#cfeaf5', '#bfe0ef', '#e8bd8a'], ['#ffe0d3', '#ffd2c1', '#d9a06c'], ['#dcedc8', '#cde3b4', '#d8ae78'], ['#e3daf7', '#d6cbf0', '#c99a78']];
  function room(l, t, r, b, lv, top) {
    const S = ROOM[Math.floor((lv - 1) / 2) % ROOM.length];
    ctx.fillStyle = S[0]; ctx.fillRect(l, t, r - l, b - t);
    ctx.fillStyle = S[1]; for (let x = Math.floor(l / 60) * 60; x < r; x += 60) ctx.fillRect(x, t, 30, b - t);
    ctx.fillStyle = 'rgba(255,255,255,.28)'; for (let y = Math.floor(t / 60) * 60; y < b; y += 60) ctx.fillRect(l, y, r - l, 30);
    ctx.fillStyle = S[2]; ctx.fillRect(l, 590, r - l, b - 590); stroke([[l, 590], [r, 590]], 4);
    ctx.fillStyle = 'rgba(91,58,50,.1)'; ctx.fillRect(l, 594, r - l, 10);
    ctx.fillStyle = 'rgba(91,58,50,.13)'; ctx.fillRect(l, t, -l, b - t); ctx.fillRect(480, t, r - 480, b - t); // 벽 바깥
    ctx.fillRect(0, t, 480, top - t);
    stroke([[0, top], [480, top]], 6, '#c98d5a'); stroke([[0, top], [0, 590]], 6, '#c98d5a'); stroke([[480, top], [480, 590]], 6, '#c98d5a');
  }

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
  function cheese0(x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 30, s / 30);
    ctx.beginPath(); ctx.moveTo(-15, 1); ctx.quadraticCurveTo(-2, -15, 12, -13); ctx.quadraticCurveTo(16, -5, 15, 2); ctx.lineTo(15, 12); ctx.quadraticCurveTo(0, 15, -15, 12); ctx.closePath(); paint('#ffd45c', 3.4);
    ctx.beginPath(); ctx.moveTo(-14, 1); ctx.quadraticCurveTo(-2, -14, 12, -12); ctx.quadraticCurveTo(15, -5, 14, 1); ctx.closePath(); ctx.fillStyle = '#ffe89a'; ctx.fill();
    stroke([[-15, 1], [15, 1]], 2.6); dot(-6, 7, 2.8, '#eda93a'); dot(4, 8.5, 2, '#eda93a'); dot(9, 5.5, 1.8, '#eda93a'); dot(5, -6, 2.4, '#f5bf4c', 1.7);
    ctx.restore();
  }
  function starCheese0(x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 32, s / 32);
    star(0, 1, 20, '#ff9d3c', 3.6); star(0, 0, 12, '#ffc66b', 0);
    dot(-4, -1, 1.9, INK, 2.4); dot(4, -1, 1.9, INK, 2.4); stroke([[-2.5, 3], [0, 5], [2.5, 3]], 1.9); dot(-8, 3, 2, '#ff6f61', 1.5); dot(8, 3, 2, '#ff6f61', 1.5);
    ctx.restore();
  }
  function cookie0(x, y, s) { ctx.save(); ctx.translate(x, y); ctx.scale(s / 38, s / 38); oval(0, 0, 18, 18, '#b9794a', 3.6, 3); dot(-4, -5, 9, 'rgba(255,255,255,.16)', 7); [[-7, -5], [5, -9], [9, 3], [-2, 5], [-10, 7], [4, 12]].forEach(p => dot(p[0], p[1], 2.9, '#5e3a2c')); ctx.restore(); }
  function jelly0(x, y, s) { ctx.save(); ctx.translate(x, y); ctx.scale(s / 38, s / 38); smooth([[-19, 14], [-17, -8], [-9, -18], [9, -18], [17, -8], [19, 14], [8, 18], [-8, 18]]); paint('#ff9ecb', 3.6); dot(-6, -9, 5, 'rgba(255,255,255,.75)', 3); dot(-6, 2, 2, INK, 2.6); dot(6, 2, 2, INK, 2.6); stroke([[-3, 7], [0, 9], [3, 7]], 2); ctx.restore(); }
  function pepper0(x, y, s) { ctx.save(); ctx.translate(x, y); ctx.scale(s / 30, s / 30); ctx.rotate(0.5); smooth([[-8, -10], [0, -13], [8, -10], [10, 2], [5, 13], [-4, 19], [-2, 10], [-9, 2]]); paint('#f5493d', 3.4); dot(-3, -4, 2.6, 'rgba(255,255,255,.7)', 4.5); oval(0, -12, 7, 4, '#7bc25c', 3, 1); stroke([[0, -14], [4, -21]], 4, INK); ctx.restore(); }
  const DRAWN = { cheese: cheese0, star: starCheese0, cookie: cookie0, jelly: jelly0, pepper: pepper0 };
  const snack = (kind, x, y, size, rot = 0, grow = 1) => sprite(kind, x, y, size, DRAWN[kind], rot, grow);

  // 햄스터. r: 반지름. mood: idle | fly | yum | fat | cry | joy, look: 보는 쪽
  function hamster(x, y, r, { mood = 'idle', t = 0, rot = 0, look = 0, sq = 0, hot = false } = {}) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(r / 26 * (1 + sq), r / 26 * (1 - sq));
    const C = hot ? '#ff9a62' : '#f3bd7c', W = '#fffaf0', fat = mood === 'fat';
    [-1, 1].forEach(d => { oval(d * 15, -20, 7, 7.5, C, 3.6, d + 2); dot(d * 15, -20, 3.4, '#ffb3ad'); });
    if (hot) for (let i = 0; i < 3; i++) { const q = 26 + Math.abs(Math.sin(t * 20 + i * 2)) * 12; poly([[-12 + i * 9, 20], [-3 + i * 9, 20], [-7 + i * 9, 20 + q * 0.7]], i % 2 ? '#ffd23c' : '#ff7a3c', 3, i); }
    oval(0, 0, 26, 24.5, C, 4, 2);
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, 24, 22.5, 0, 0, TAU); ctx.clip(); dot(look * 2, 14, 20, W, 14); dot(look * 2, -17, 4, W, 12); ctx.restore();
    const m = look * 4, puff = fat ? 12 : mood === 'yum' ? 9 : 6.5;
    [-1, 1].forEach(d => { oval(d * (fat ? 17 : 15) + m, 6, puff, puff * 0.86, W, fat || mood === 'yum' ? 3 : 0, d + 4); dot(d * (fat ? 18 : 17) + m, 5, 4, 'rgba(255,110,120,.55)', 3); });
    [-1, 1].forEach(d => {
      const q = d * 9 + m;
      if (mood === 'joy' || mood === 'yum') stroke([[q - 4, -4], [q, -9], [q + 4, -4]], 3.4); else if (fat) stroke([[q - 4 * d, -9], [q + 3 * d, -6], [q - 4 * d, -3]], 3.4); else if (mood === 'cry') { stroke([[q - 4, -8], [q, -4], [q + 4, -8]], 3.4); oval(q + d * 3, 3 + (t * 18 % 8), 2.8, 4, '#8fd3f5', 2); } else dot(q, -6, mood === 'fly' ? 4.4 : 3.6, INK, mood === 'fly' ? 5.6 : 4.6);
    });
    dot(m, 0, 2.8, '#ff8a92', 2.1);
    if (mood === 'fly' || mood === 'joy') oval(m, 8, 4, 5, '#e2646f', 3); else stroke([[m - 4, 4], [m - 2, 6.5], [m, 4], [m + 2, 6.5], [m + 4, 4]], 2.6);
    ctx.restore();
  }

  // 새총. hold: 고무줄이 잡힌 자리
  function sling(x, y, hold) { for (const d of [-1, 1]) { stroke([[x + d * 27, y - 8], hold], 9); stroke([[x + d * 27, y - 8], hold], 5, '#ff8a80'); } }
  function fork(x, y) { const w = [[[x, y + 76], [x, y + 32]], [[x, y + 34], [x - 18, y + 16], [x - 27, y - 10]], [[x, y + 34], [x + 18, y + 16], [x + 27, y - 10]]]; w.forEach(p => stroke(p, 19)); w.forEach(p => stroke(p, 11.5, '#c98d5a')); stroke([[x - 8, y + 50], [x + 8, y + 50]], 6, '#fff2cf'); }

  function bed(x, y, w, sq = 0) {
    ctx.save(); ctx.translate(x, y); ctx.scale(1 + sq * 0.15, 1 - sq * 0.5);
    dot(0, 18, w * 0.5, 'rgba(60,45,30,.25)', 6);
    smooth([[-w / 2, 0], [-w / 2 + 6, -9], [-w / 4, -4], [w / 4, -4], [w / 2 - 6, -9], [w / 2, 0], [w / 2 - 4, 15], [0, 18], [-w / 2 + 4, 15]]); paint('#b9a4f0', 4);
    stroke([[-w / 2 + 10, 7], [w / 2 - 10, 7]], 3, '#e2d8ff'); heart(0, 6, 6, '#ffd1dc', 2.4);
    ctx.restore();
  }
  // 별치즈를 들고 달아나는 생쥐
  function mouse(x, y, dir, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
    snack('star', 0, -20, 32, Math.sin(t * 9) * 0.14);
    const s = Math.sin(t * 22) * 4;
    ctx.beginPath(); ctx.moveTo(-14, 6); ctx.quadraticCurveTo(-30, 4, -30, -8 + s); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
    oval(-6 + s, 17, 4.5, 3, '#ffc9c0', 2.6, 1); oval(7 - s, 17, 4.5, 3, '#ffc9c0', 2.6, 2);
    smooth([[-16, 14], [-15, -2], [-4, -9], [10, -4], [21, 8], [14, 15], [0, 17]]); paint('#c3bcc9', 3.6);
    oval(1, -8, 6, 6, '#c3bcc9', 3.2, 3); dot(1, -8, 2.8, '#ffb3ad'); dot(11, 3, 2.2, INK, 3); dot(21, 8, 3, '#ff8a92');
    ctx.restore();
  }

  window.Draw = {
    begin(c, t, ratio = 2) { ctx = c; boil = Math.floor(t * 7); dpr = ratio; },
    paint, oval, poly, stroke, text, roundBox, heart, star, dot, room, snack, hamster, sling, fork, bed, mouse,
  };
})();
