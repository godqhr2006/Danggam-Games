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

  const HUE = { L: '#7cc7f5', R: '#ff9ab4', B: '#ffd95a' };
  const SEA = [['#8fdcf0', '#4fa9dc'], ['#a6b8f5', '#6a7fd6'], ['#9fe6d2', '#4db3a8'], ['#d4b3f0', '#8d6fcb']];

  /* ---------- 바닷속 무대. pulse: 박자마다 1에서 0으로 ---------- */
  function sea(l, t, r, b, lv, time, pulse, layers) {
    const S = SEA[Math.floor((lv - 1) / 2) % SEA.length], g = ctx.createLinearGradient(0, t, 0, 560);
    g.addColorStop(0, S[0]); g.addColorStop(1, S[1]);
    ctx.fillStyle = g; ctx.fillRect(l, t, r - l, b - t);
    ctx.fillStyle = `rgba(255,255,255,${0.07 + layers * 0.018 + pulse * 0.03})`; // 물 위에서 비치는 빛
    for (let i = 0; i < 5; i++) { const x = 20 + i * 110 + Math.sin(time * 0.6 + i) * 14; ctx.beginPath(); ctx.moveTo(x - 14, t); ctx.lineTo(x + 24, t); ctx.lineTo(x + 78, 560); ctx.lineTo(x - 66, 560); ctx.fill(); }
    for (let i = 0; i < 14; i++) { const q = (time * (18 + i % 4 * 9) + i * 137) % 640, x = l + (i * 97.3 % 1) * 0 + (i * 173 % Math.max(1, r - l)); ctx.globalAlpha = 0.5; oval(x + Math.sin(time + i) * 8, 580 - q, 4 + i % 3 * 2, 4 + i % 3 * 2, 'rgba(255,255,255,.35)', 2, i); ctx.globalAlpha = 1; }
    for (let x = Math.floor(l / 90) * 90 + 20, i = 0; x < r; x += 90, i++) { const h = 60 + (i * 37 % 40), q = Math.sin(time * 1.5 + i) * 8, w = [[x, 566], [x + q * 0.4, 566 - h * 0.5], [x + q, 566 - h]]; stroke(w, 13); stroke(w, 7, i % 2 ? '#6cc287' : '#f59aa9'); }
    ctx.beginPath(); ctx.moveTo(l, b); for (let x = l; x <= r + 24; x += 24) ctx.lineTo(x, 556 + Math.sin(x * 0.03) * 6); ctx.lineTo(r + 24, b); ctx.closePath(); paint('#f6dfae', 4);
    for (let x = Math.floor(l / 60) * 60; x < r; x += 60) dot(x + 20, 610 + (x % 7) * 3, 3, '#e3c48a');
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
  function fish0(x, y, s, color) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 60, s / 60);
    poly([[-16, 0], [-33, -14], [-29, 0], [-33, 14]], color, 4, 2);
    smooth([[-20, 0], [-10, -17], [8, -21], [25, -9], [28, 3], [20, 15], [2, 20], [-14, 13]]); paint(color, 4);
    ctx.save(); ctx.globalAlpha = 0.45; dot(3, 11, 15, '#fff', 6); ctx.restore();
    dot(13, -4, 6, '#fff', 7); dot(14.5, -3.5, 3.6, INK, 4.6); dot(7, 6, 4, 'rgba(255,90,110,.45)', 3);
    ctx.beginPath(); ctx.arc(21, 4, 4, 0.6, 2.4); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    stroke([[-6, -5], [-2, 0], [-6, 6]], 3); ctx.restore();
  }
  const fish = (x, y, side, dir, size = 56, rot = 0) => { ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1); sprite('fish' + side, 0, 0, size, (a, b, s) => fish0(a, b, s, HUE[side]), rot); ctx.restore(); };
  const quiz = (x, y) => { oval(x, y, 23, 23, 'rgba(255,255,255,.75)', 4, 2); text('?', x, y + 1, 26, '#fff27a'); };
  // 연타 복어. puff: 부푼 정도
  function puffer(x, y, puff, t) {
    const r = 26 + puff * 24;
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + t * 0.4; poly([[x + Math.cos(a - 0.13) * r, y + Math.sin(a - 0.13) * r], [x + Math.cos(a) * (r + 10), y + Math.sin(a) * (r + 10)], [x + Math.cos(a + 0.13) * r, y + Math.sin(a + 0.13) * r]], '#ffb84d', 3, i); }
    oval(x, y, r, r, '#ffd95a', 4, 3); dot(x, y + r * 0.45, r * 0.7, '#fff6d8', r * 0.42);
    for (const d of [-1, 1]) { dot(x + d * r * 0.42, y - 5, 6, '#fff', 7); dot(x + d * r * 0.42, y - 5, 3.4, INK, 4.4); dot(x + d * r * 0.7, y + 6, 5, 'rgba(255,90,110,.5)', 3.4); }
    oval(x, y + 7, 5, 4 + puff * 3, '#e2646f', 3, 1);
  }

  function lane(x, top, ring, side, glow) {
    ctx.globalAlpha = 0.2 + glow * 0.25; roundBox(x - 36, top, 72, ring - top, 30, '#fff', 0); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(x, ring, 33 + glow * 4, 0, TAU); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 5; ctx.strokeStyle = glow > 0.1 ? '#fff27a' : HUE[side]; ctx.stroke();
  }
  // 북. q: 눌린 정도
  function drum(x, y, side, q) {
    dot(x, y + 62, 60, 'rgba(60,45,60,.2)', 9);
    ctx.beginPath(); ctx.moveTo(x - 58, y + q * 7); ctx.quadraticCurveTo(x - 60, y + 40, x - 44, y + 60); ctx.lineTo(x + 44, y + 60); ctx.quadraticCurveTo(x + 60, y + 40, x + 58, y + q * 7); ctx.closePath(); paint(HUE[side], 4);
    for (let i = 0; i < 4; i++) poly([[x - 50 + i * 26, y + 24], [x - 37 + i * 26, y + 54], [x - 24 + i * 26, y + 24]], 'rgba(255,255,255,.5)', 0, i);
    oval(x, y + q * 7, 60, 22 - q * 4, '#fff6e2', 4, 2); oval(x, y + q * 7, 42, 14 - q * 3, null, 2.6, 3);
  }

  // 문어. arm: 양팔이 내려친 정도 [왼, 오], mood: idle | joy | wow | cry
  function octopus(x, y, { size = 1, mood = 'idle', t = 0, bob = 0, arm = [0, 0], reach = null, color = '#ff9d8a' } = {}) {
    ctx.save(); ctx.translate(x, y); ctx.scale(size, size);
    const D = '#f07f70';
    for (let i = 0; i < 6; i++) { const q = -45 + i * 18, w = Math.sin(t * 4 + i) * 5, p = [[q * 0.6, 26], [q, 46], [q * 1.25 + w, 60]]; stroke(p, 21); stroke(p, 13.5, i % 2 ? D : color); }
    [0, 1].forEach(i => { // 북채를 든 팔
      const d = i ? 1 : -1, hx = reach ? d * reach : d * 62, up = (1 - arm[i]) * 36, p = [[d * 34, 16], [d * 54, 24 - up * 0.4], [hx - d * 26, 14 - up]];
      stroke([[hx - d * 30, 12 - up], [hx + d * 4, 26 - up * 0.45]], 9); stroke([[hx - d * 30, 12 - up], [hx + d * 4, 26 - up * 0.45]], 4, '#e9b876'); oval(hx + d * 6, 27 - up * 0.45, 7, 7, '#fff6e2', 3.4, i);
      stroke(p, 21); stroke(p, 13.5, color);
    });
    ctx.save(); ctx.scale(1 + bob * 0.05, 1 - bob * 0.07);
    smooth([[-40, 34], [-46, 8], [-48, -26], [-30, -56], [0, -64], [30, -56], [48, -26], [46, 8], [40, 34], [0, 42]]); paint(color, 4);
    dot(-20, -40, 11, 'rgba(255,255,255,.4)', 7);
    for (const d of [-1, 1]) {
      const q = d * 18;
      if (mood === 'joy') stroke([[q - 7, 0], [q, -8], [q + 7, 0]], 4.4); else if (mood === 'cry') { stroke([[q - 7, -5], [q, 0], [q + 7, -5]], 4.4); oval(q + d * 5, 10 + (t * 20 % 12), 4, 6, '#d6f3ff', 2.4); } else { dot(q, -4, mood === 'wow' ? 8 : 6, INK, mood === 'wow' ? 11 : 9); dot(q - 2, -8, 2.4, '#fff'); }
      dot(d * 32, 10, 8, 'rgba(255,90,110,.5)', 5);
    }
    if (mood === 'joy') { ctx.beginPath(); ctx.moveTo(-9, 9); ctx.quadraticCurveTo(0, 28, 9, 9); ctx.closePath(); paint('#c94f62', 3.4); } else oval(0, 14, mood === 'wow' ? 7 : 5, mood === 'wow' ? 9 : 5.5, '#c94f62', 3.4, 1);
    ctx.restore();
    ctx.restore();
  }

  // 악기를 든 바다 친구들 0~4: 게, 불가사리, 해마, 거북, 해파리. on: 들어온 정도
  function friend(k, x, y, t, bob, on) {
    ctx.save(); ctx.translate(x, y + (1 - on) * 90 - bob * 9); ctx.rotate(Math.sin(t * 3 + k) * 0.06);
    const face = (dy, s = 1) => { for (const d of [-1, 1]) { dot(d * 7 * s, dy, 2.6, INK, 3.4); dot(d * 12 * s, dy + 5, 3.4, 'rgba(255,90,110,.5)', 2.4); } stroke([[-3, dy + 4], [0, dy + 6.5], [3, dy + 4]], 2.6); };
    if (k === 0) { [-1, 1].forEach(d => { stroke([[d * 14, 2], [d * 25, -8 - bob * 6]], 6); oval(d * 27, -15 - bob * 6, 8, 9, '#ff7a66', 3.4, d + 2); stroke([[d * 27, -15 - bob * 6], [d * 29, -25 - bob * 6]], 3); }); oval(0, 6, 21, 15, '#ff7a66', 4, 1); face(3); }
    if (k === 1) { star(0, 0, 28, '#ffc14d', 4, Math.sin(t * 5) * 0.1); face(-1, 0.8); }
    if (k === 2) { smooth([[-10, -22], [4, -27], [13, -18], [8, -6], [13, 8], [4, 22], [-9, 18], [-4, 8], [-12, -4]]); paint('#b79cf2', 4); stroke([[10, -16], [23, -14]], 8); stroke([[10, -16], [23, -14]], 3.4, '#b79cf2'); dot(3, -17, 2.8, INK, 3.6); poly([[-11, -4], [-21, 0], [-10, 7]], '#e2d5ff', 3, 2); }
    if (k === 3) { oval(18, -8, 11, 10, '#a5dc86', 4, 3); dot(21, -10, 2.6, INK, 3.4); oval(-4, 4, 23, 16, '#5fae6e', 4, 1); stroke([[-14, 0], [-4, 9], [8, 0]], 3, '#a5dc86'); oval(-16, 18, 7, 4.6, '#a5dc86', 3, 1); oval(9, 18, 7, 4.6, '#a5dc86', 3, 2); }
    if (k === 4) { for (let i = 0; i < 4; i++) stroke([[-12 + i * 8, 6], [-12 + i * 8 + Math.sin(t * 6 + i) * 4, 16], [-12 + i * 8, 25]], 4, '#f3a6dd'); ctx.beginPath(); ctx.moveTo(-23, 8); ctx.quadraticCurveTo(-24, -24, 0, -25); ctx.quadraticCurveTo(24, -24, 23, 8); ctx.quadraticCurveTo(0, 14, -23, 8); paint('#ffc9ef', 4); face(-5); }
    ctx.restore();
  }
  function ink(y, h, a, t) {
    ctx.save(); ctx.globalAlpha = a;
    for (const x of [120, 360]) { const p = []; for (let i = 0; i < 16; i++) { const q = i / 16 * TAU, r = 1 + Math.sin(i * 5.1 + x) * 0.13 + Math.sin(t * 2 + i) * 0.03; p.push([x + Math.cos(q) * 62 * r, y + Math.sin(q) * h * r]); } smooth(p); paint('#4c4468', 4); dot(x - 22, y - h * 0.4, 9, 'rgba(255,255,255,.25)', 6); }
    ctx.restore();
  }

  window.Draw = {
    HUE,
    begin(c, t, ratio = 2) { ctx = c; boil = Math.floor(t * 7); dpr = ratio; },
    paint, oval, poly, stroke, text, roundBox, heart, star, dot, sea, fish, quiz, puffer, lane, drum, octopus, friend, ink,
  };
})();
