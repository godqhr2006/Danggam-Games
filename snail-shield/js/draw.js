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

  /* ---------- 친구들: 머리 가운데가 (x, y), 반지름은 약 40 ---------- */
  const PALS = {
    squirrel: { fur: '#dd9253', inner: '#ffd9b0', rx: 40, ry: 35, ear: 'point', muzzle: '#ffe9d0', size: 1 },
    monkey: { fur: '#a5714e', inner: '#ffd0a8', rx: 38, ry: 34, ear: 'big', muzzle: '#ffd9b8', size: 1 },
    mole: { fur: '#8d7f92', inner: '#ff9fb0', rx: 42, ry: 37, ear: 'none', size: 1 },
    pot: { fur: '#c9975f', inner: '#f3d3ae', rx: 42, ry: 37, ear: 'round', muzzle: '#f3d9ba', size: 1 },
    boss: { fur: '#b9b2bd', inner: '#6d6470', rx: 46, ry: 38, ear: 'round', muzzle: '#fff', size: 1.55 },
  };

  // mood: idle(심술) | wow | dizzy | joy
  function face(x, y, kind, { mood = 'idle', size = 0.62, t = 0, look = 0 } = {}) {
    const p = PALS[kind], { rx, ry } = p, L = 5;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(p.size * size, p.size * size);
    for (const d of [-1, 1]) {
      ctx.save();
      ctx.scale(d, 1);
      if (p.ear === 'round') { oval(rx * 0.72, -ry * 0.78, 15, 15, p.fur, L, 2); dot(rx * 0.72, -ry * 0.78, 7.5, p.inner); }
      if (p.ear === 'big') { oval(rx * 0.86, -ry * 0.8, 21, 21, p.fur, L, 2); dot(rx * 0.86, -ry * 0.8, 12, p.inner); }
      if (p.ear === 'point') { poly([[11, -ry + 5], [31, -ry - 21], [rx - 3, -ry * 0.42]], p.fur, L, 2); poly([[19, -ry + 3], [29, -ry - 9], [33, -ry * 0.6]], p.inner, 0, 2); }
      if (p.ear === 'flap') poly([[14, -ry + 3], [40, -ry - 13], [rx - 2, -ry * 0.35]], p.inner, L, 2);
      if (p.ear === 'long') { ctx.translate(15, -ry + 6); ctx.rotate(0.16 + (mood === 'cry' ? 0.8 : Math.sin(t * 3) * 0.06)); oval(0, -21, 11, 27, p.fur, L, 2); dot(0, -20, 5, p.inner, 17); }
      if (p.ear === 'eye') oval(22, -ry + 3, 16, 16, p.fur, L, 2);
      ctx.restore();
    }
    if (p.ear === 'tuft') stroke([[-6, -ry - 9], [0, -ry + 2], [1, -ry - 14], [3, -ry + 2], [9, -ry - 8]], L);
    oval(0, 0, rx, ry, p.fur, L, 1);
    if (p.ear === 'eye') for (const d of [-1, 1]) dot(d * 22, -ry + 6, 12.5, p.fur);
    if (kind === 'boss') { dot(-17, -2, 17, '#6d6470', 13); dot(17, -2, 17, '#6d6470', 13); poly([[-9, -ry + 3], [0, -ry + 1], [9, -ry + 3], [0, -ry + 19]], '#6d6470', 0, 2); }
    if (kind === 'squirrel') [[-9, 12], [0, 15], [9, 12]].forEach(([q, h]) => stroke([[q, -ry + 5], [q, -ry + h]], 4, '#a9622f'));

    const top = p.ear === 'eye', ey = top ? -ry + 3 : -4, ex = top ? 22 : rx * 0.44, k = look * 3.4;
    if (p.muzzle) oval(0, 13, 17, 13, p.muzzle, 0, 3);
    for (const d of [-1, 1]) {
      const q = d * ex;
      if (mood === 'joy') stroke([[q - 7, ey + 3], [q, ey - 5], [q + 7, ey + 3]], L);
      else if (mood === 'dizzy') { stroke([[q - 6, ey - 6], [q + 6, ey + 6]], L); stroke([[q + 6, ey - 6], [q - 6, ey + 6]], L); }
      else if (mood === 'cry') {
        stroke([[q - 6, ey - 1], [q, ey + 3], [q + 6, ey - 1]], L);
        const f = (t * 1.6 + (d > 0 ? 0.4 : 0)) % 1;
        ctx.globalAlpha = 1 - f; oval(q + d * 5, ey + 10 + f * 22, 5.5, 8, '#8fd3f5', 2.4); ctx.globalAlpha = 1;
      } else {
        const r = mood === 'wow' ? 8 : 6;
        oval(q + k, ey + 1, r, r * 1.2, INK, 0, 1);
        dot(q + k + 2, ey - 2, 2.3, '#fff');
        if (mood === 'idle') stroke([[q + d * 9, ey - 14], [q - d * 5, ey - 9]], 4.4);
      }
      dot(d * (ex + 10), ey + (top ? 26 : 13), 7, 'rgba(255,110,110,.45)', 5);
    }
    const my = top ? 6 : 11;
    if (p.ear === 'tuft') poly([[-9, my - 1], [0, my - 7], [9, my - 1], [0, my + (mood === 'joy' || mood === 'wow' ? 11 : 6)]], '#ff9a3d', 3.5, 4);
    else {
      if (kind === 'mole') { oval(0, my - 3, 13, 9.5, p.inner, 3.5, 3); dot(-4.5, my - 3, 2.6, INK, 3.6); dot(4.5, my - 3, 2.6, INK, 3.6); }
      else if (kind !== 'frog') dot(0, my - 5, 5, kind === 'bear' ? INK : '#ff7f95', 3.8);
      const m = my + (kind === 'mole' ? 10 : 2), w = kind === 'frog' ? 1.7 : 1;
      if (mood === 'joy') { ctx.beginPath(); ctx.moveTo(-10 * w, m); ctx.quadraticCurveTo(0, m + 20, 10 * w, m); ctx.closePath(); paint('#e2646f', 3.5); }
      else if (mood === 'wow') oval(0, m + 5, 5 * w, 7, '#e2646f', 3.5);
      else if (mood === 'cry') { ctx.beginPath(); ctx.moveTo(-9 * w, m + 11); ctx.quadraticCurveTo(0, m - 5, 9 * w, m + 11); ctx.closePath(); paint('#e2646f', 3.5); }
      else if (mood === 'dizzy') oval(0, m + 5, 4 * w, 4, '#e2646f', 3);
      else stroke([[-8 * w, m], [-4 * w, m + 5], [0, m], [4 * w, m + 5], [8 * w, m]], 4);
    }
    ctx.restore();
  }

  /* ---------- 텃밭 ---------- */
  // 레벨이 오르면 낮 → 노을 → 밤으로 바뀐다
  const SKY = [['#c4e8a0', '#b5df90', '#8cc56c'], ['#f4dca0', '#eccf8c', '#c4b15f'], ['#a8c8cf', '#9abcc5', '#6f9fa5'], ['#d9e2f7', '#cbd6f0', '#9db2dc']];
  const theme = lv => SKY[Math.floor((lv - 1) / 5) % SKY.length];
  function garden(l, t, r, b, lv, cx, cy, time) {
    const S = theme(lv), hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
    ctx.fillStyle = S[0]; ctx.fillRect(l, t, r - l, b - t);
    for (let y = Math.floor(t / 74); y * 74 < b; y++) for (let x = Math.floor(l / 74); x * 74 < r; x++) {
      const px = x * 74 + 37, py = y * 74 + 37, k = hash(x, y), out = Math.hypot((px - cx) / 150, (py - cy) / 180) > 1;
      if ((x + y) & 1) dot(px, py, 40, S[1], 36);
      if (!out) continue;
      if (k < 0.25) [[-13, 6], [9, -8], [15, 13]].forEach(([a, q], i) => { for (let j = 0; j < 5; j++) dot(px + a + Math.cos(j * 1.257) * 4.4, py + q + Math.sin(j * 1.257) * 4.4, 3.2, ['#fff', '#ffc4d6', '#fff2a8'][(i + Math.floor(k * 40)) % 3]); dot(px + a, py + q, 2.8, '#ffb52e'); });
      else if (k < 0.33) { oval(px + 4, py + 6, 15, 11, '#dcd8d2', 3.2, px); oval(px - 11, py + 11, 9, 7, '#ece8e2', 3.2, py); }
      else [[-14, 8], [8, -10], [16, 15]].forEach(([a, q]) => stroke([[px + a - 4, py + q - 6], [px + a, py + q], [px + a + 4, py + q - 6]], 2.6, S[2]));
    }
    // 가운데 밭과 상추
    oval(cx, cy + 6, 112, 110, 'rgba(91,58,50,.12)', 0, 4);
    oval(cx, cy, 108, 104, '#d9b48a', 4, 4);
    oval(cx, cy, 92, 88, '#e6c69e', 0, 4);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.3, x = cx + Math.cos(a) * 98, y = cy + Math.sin(a) * 94, w = Math.sin(time * 2 + i) * 0.1; for (const d of [-0.7, 0.7, 0]) { ctx.save(); ctx.translate(x, y + 5); ctx.rotate(d + w); oval(0, -7, 5, 9, d ? '#8fcf6a' : '#b4e48c', 2.4, i); ctx.restore(); } }
  }

  function bush(x, y, t, lv, hole) {
    if (hole) { oval(x, y + 24, 38, 15, '#b98a62', 4, 2); [[-28, 18, 9], [-10, 25, 8], [12, 25, 9], [29, 18, 8]].forEach(([a, b, r]) => oval(x + a, y + b, r, r * 0.8, '#cda179', 3, a)); return; }
    const c = theme(lv)[2], w = Math.sin(t * 2 + x) * 1;
    [[-26, 20, 18], [26, 20, 18], [0, 24, 22]].forEach(([a, b, r]) => oval(x + a + w, y + b, r, r * 0.85, c, 4, a));
    [[-24, 14], [4, 16], [24, 13]].forEach(([a, b]) => dot(x + a + w, y + b, 4.5, 'rgba(255,255,255,.35)', 3));
  }

  // 던질 것과 먹을 것. rot: 도는 각도
  function item(kind, x, y, { rot = 0, size = 1 } = {}) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(size, size);
    if (kind !== 'food' && kind !== 'heart') ctx.rotate(rot);
    if (kind === 'acorn') { smooth([[-10, -3], [0, -6], [10, -3], [9, 8], [0, 16], [-9, 8]]); paint('#e0a35c', 3.4); poly([[-13, -2], [-9, -11], [0, -14], [9, -11], [13, -2]], '#9a6238', 3.4, 2); stroke([[0, -14], [2, -19]], 4); }
    if (kind === 'banana') { ctx.beginPath(); ctx.moveTo(-15, -9); ctx.quadraticCurveTo(-3, 11, 17, -5); ctx.quadraticCurveTo(9, 18, -6, 13); ctx.quadraticCurveTo(-17, 7, -15, -9); ctx.closePath(); paint('#ffdd4a', 3.4); }
    if (kind === 'clod') { poly([[-12, -5], [-3, -13], [10, -9], [14, 3], [4, 13], [-9, 10]], '#b98a62', 3.4, 5); dot(-3, -3, 2.6, '#8f6644'); dot(5, 4, 2.2, '#8f6644'); }
    if (kind === 'cone') { oval(0, 0, 13, 16, '#b06f43', 3.4, 3); [[-6, -7], [5, -7], [0, 0], [-6, 6], [6, 6]].forEach(([a, b]) => stroke([[a - 4, b - 2], [a, b + 3], [a + 4, b - 2]], 2.4)); }
    if (kind === 'food') { smooth([[-13, -6], [0, -9], [13, -6], [9, 7], [0, 16], [-9, 7]]); paint('#ff6b70', 3.4); [[-5, 0], [5, 0], [0, 7]].forEach(([a, b]) => dot(a, b, 1.7, '#ffe28a')); poly([[-10, -8], [0, -14], [10, -8], [0, -4]], '#79c05b', 3, 2); }
    if (kind === 'heart') heart(0, 0, 13, '#ff8fa3', 3.4);
    ctx.restore();
  }

  // 장난꾸러기. up: 덤불 위로 올라온 정도(0~1), wind: 던질 준비(0~1)
  function foe(x, y, kind, { up = 1, wind = 0, mood = 'idle', t = 0, item: held = null, pot = false, look = 0, size = 0.62, shake = 0 } = {}) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x - 90, y - 130, 180, 130 + 26); ctx.clip();
    const s = size * (kind === 'boss' ? 1.5 : 1), q = y - 6 + (1 - up) * 70 - wind * 5 + Math.sin(t * 5) * 1.2, X = x + shake;
    if (held) { // 던지려고 머리 위로 번쩍
      const h = q - 30 * (s / 0.62) - wind * 14;
      for (const d of [-1, 1]) { stroke([[X + d * 20 * s / 0.62, q + 12], [X + d * 9, h + 12]], 12); stroke([[X + d * 20 * s / 0.62, q + 12], [X + d * 9, h + 12]], 5.5, PALS[kind].fur); }
      face(X, q, kind, { mood, size, t, look });
      item(held, X, h, { rot: Math.sin(t * 30) * 0.2 * wind, size: 1.1 });
    } else face(X, q, kind, { mood, size, t, look });
    if (pot) { roundBox(X - 24, q - 40, 48, 25, 8, '#a9b8c9', 4); stroke([[X - 31, q - 15], [X + 31, q - 15]], 7); stroke([[X - 30, q - 15], [X + 30, q - 15]], 2.6, '#dfe8f0'); stroke([[X - 15, q - 33], [X - 5, q - 33]], 3.4, '#fff'); }
    ctx.restore();
  }

  /* ---------- 달팽이 ---------- */
  function snail(x, y, { mood = 'idle', look = 0, t = 0, size = 1, tilt = 0 } = {}) {
    const lx = Math.cos(look) * 3, ly = Math.sin(look) * 3, b = Math.sin(t * 4) * 1.2, d = Math.cos(look) < -0.2 ? -1 : 1;
    ctx.save();
    ctx.translate(x, y); ctx.scale(size * d, size); ctx.rotate(tilt);
    dot(0, 25, 32, 'rgba(91,58,50,.18)', 7);
    smooth([[-34, 24], [-26, 13], [-4, 12], [6, 4], [10, -10], [24, -12], [32, 0], [29, 18], [20, 26], [-10, 27]]); paint('#ffe9b8', 4); // 몸
    const E = [[13, -24 + b], [28, -23 - b]];
    E.forEach(([a, q]) => { stroke([[a + (a > 20 ? -3 : 3), -8], [a, q]], 8.5); stroke([[a + (a > 20 ? -3 : 3), -8], [a, q]], 3.4, '#ffe9b8'); });
    oval(-10, -2, 23, 22, '#ff9fb8', 4, 6); // 껍데기
    ctx.beginPath(); for (let i = 0; i <= 26; i++) { const a = i * 0.42, r = 16 - i * 0.55; ctx[i ? 'lineTo' : 'moveTo'](-10 + Math.cos(a) * r, -2 + Math.sin(a) * r); } ctx.lineWidth = 4; ctx.strokeStyle = '#e8708f'; ctx.lineCap = 'round'; ctx.stroke();
    E.forEach(([a, q]) => {
      oval(a, q, 7.5, 7.5, '#fff', 3.2, a);
      if (mood === 'joy') stroke([[a - 4, q + 1], [a, q - 3], [a + 4, q + 1]], 3);
      else if (mood === 'ouch') { stroke([[a - 3, q - 3], [a + 3, q + 3]], 2.8); stroke([[a + 3, q - 3], [a - 3, q + 3]], 2.8); } else dot(a + lx * d, q + ly, 3.6, INK);
    });
    dot(13, 7, 4, 'rgba(255,110,110,.5)', 3); dot(29, 6, 3, 'rgba(255,110,110,.5)', 2.6);
    if (mood === 'joy') { ctx.beginPath(); ctx.moveTo(16, 5); ctx.quadraticCurveTo(21, 16, 27, 4); ctx.closePath(); paint('#e2646f', 2.8); } else if (mood === 'ouch') oval(21, 9, 4, 4.5, '#e2646f', 2.8); else stroke([[17, 6], [21, 9], [26, 6]], 3);
    ctx.restore();
  }

  // a 방향을 막는 방패. h: 절반 너비, bang: 막은 순간(0~1)
  function shield(x, y, a, h, r, { bang = 0, fever = 0, t = 0 } = {}) {
    const R = r + 6 - bang * 7, arc = (q, w, c, s = h) => { ctx.beginPath(); ctx.arc(x, y, q, a - s, a + s); ctx.lineCap = 'round'; ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); };
    if (fever) arc(R, 34 + Math.sin(t * 14) * 4, 'rgba(255,242,122,.7)');
    arc(R, 23, INK);
    arc(R, 15, fever ? `hsl(${(t * 300) % 360},90%,74%)` : '#7ecbf0');
    arc(R + 3.5, 4, 'rgba(255,255,255,.75)', h - 0.08);
    for (const s of [-0.62, 0.62]) { const q = a + h * s; stroke([[x + Math.cos(q) * (R - 6), y + Math.sin(q) * (R - 6)], [x + Math.cos(q) * (R + 6), y + Math.sin(q) * (R + 6)]], 3.4, '#4a9fd0'); }
    star(x + Math.cos(a) * R, y + Math.sin(a) * R, 11 + bang * 7, '#ffe14d', 3, a + Math.PI / 2);
  }

  window.Draw = {
    PALS,
    begin(c, t, ratio = 1) { ctx = c; boil = Math.floor(t * 7); dpr = ratio; },
    paint, oval, poly, stroke, text, roundBox, heart, star, dot, face, garden, bush, item, foe, snail, shield,
  };
})();
