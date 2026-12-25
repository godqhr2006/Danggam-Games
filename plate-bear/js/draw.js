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
    frog: { fur: '#a5d977', inner: '#fff', rx: 44, ry: 33, ear: 'eye', size: 0.98 },
    pig: { fur: '#ffb3bd', inner: '#ff8fa3', rx: 43, ry: 38, ear: 'flap', size: 1 },
    chick: { fur: '#ffdc55', inner: '#ff9a3d', rx: 40, ry: 37, ear: 'tuft', size: 1 },
    penguin: { fur: '#5d74ad', inner: '#fff', rx: 41, ry: 38, ear: 'none', size: 1 },
    bear: { fur: '#c08453', inner: '#f3d3ae', rx: 43, ry: 38, ear: 'round', muzzle: '#f3d9ba', size: 1 },
    mouse: { fur: '#c9c5d6', inner: '#ffc4cf', rx: 38, ry: 33, ear: 'big', size: 1 },
    cat: { fur: '#ffc27a', inner: '#ffb3bd', rx: 43, ry: 36, ear: 'point', size: 1 },
    gray: { fur: '#9aa3b5', inner: '#ffb3bd', rx: 43, ry: 36, ear: 'point', size: 1 },
    rabbit: { fur: '#fffaf4', inner: '#ffc4cf', rx: 38, ry: 35, ear: 'long', size: 0.96 },
  };

  // mood: idle | joy | wow | cry | sleep
  function face(x, y, kind, { mood = 'idle', size = 0.5, t = 0, look = 0 } = {}) {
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
    if (kind === 'penguin') { dot(-14, 5, 18, '#fff', 21); dot(14, 5, 18, '#fff', 21); dot(0, 17, 25, '#fff', 14); }
    if (kind === 'cat') [[-9, 12], [0, 15], [9, 12]].forEach(([q, h]) => stroke([[q, -ry + 5], [q, -ry + h]], 4, '#e08a3c'));

    const top = p.ear === 'eye', ey = top ? -ry + 3 : -4, ex = top ? 22 : kind === 'penguin' ? 14 : rx * 0.44, k = look * 3.4;
    if (p.muzzle) oval(0, 13, 17, 13, p.muzzle, 0, 3);
    for (const d of [-1, 1]) {
      const q = d * ex;
      if (mood === 'joy') stroke([[q - 7, ey + 3], [q, ey - 5], [q + 7, ey + 3]], L);
      else if (mood === 'sleep') stroke([[q - 7, ey - 1], [q, ey + 4], [q + 7, ey - 1]], L);
      else if (mood === 'cry') {
        stroke([[q - 6, ey - 1], [q, ey + 3], [q + 6, ey - 1]], L);
        const f = (t * 1.6 + (d > 0 ? 0.4 : 0)) % 1;
        ctx.globalAlpha = 1 - f; oval(q + d * 5, ey + 10 + f * 22, 5.5, 8, '#8fd3f5', 2.4); ctx.globalAlpha = 1;
      } else {
        const r = mood === 'wow' ? 8 : 6;
        oval(q + k, ey + 1, r, r * 1.2, INK, 0, 1);
        dot(q + k + 2, ey - 2, 2.3, '#fff');
      }
      dot(d * (ex + (kind === 'penguin' ? 12 : 10)), ey + (top ? 26 : 13), 7, 'rgba(255,110,110,.45)', 5);
    }
    const my = top ? 6 : 11;
    if (p.ear === 'tuft' || kind === 'penguin') poly([[-9, my - 1], [0, my - 7], [9, my - 1], [0, my + (mood === 'joy' || mood === 'wow' ? 11 : 6)]], '#ff9a3d', 3.5, 4);
    else {
      if (kind === 'pig') { oval(0, my - 3, 13, 9.5, p.inner, 3.5, 3); dot(-4.5, my - 3, 2.6, INK, 3.6); dot(4.5, my - 3, 2.6, INK, 3.6); }
      else if (kind !== 'frog') dot(0, my - 5, 5, kind === 'bear' ? INK : '#ff7f95', 3.8);
      const m = my + (kind === 'pig' ? 10 : 2), w = kind === 'frog' ? 1.7 : 1;
      if (mood === 'joy') { ctx.beginPath(); ctx.moveTo(-10 * w, m); ctx.quadraticCurveTo(0, m + 20, 10 * w, m); ctx.closePath(); paint('#e2646f', 3.5); }
      else if (mood === 'wow') oval(0, m + 5, 5 * w, 7, '#e2646f', 3.5);
      else if (mood === 'cry') { ctx.beginPath(); ctx.moveTo(-9 * w, m + 11); ctx.quadraticCurveTo(0, m - 5, 9 * w, m + 11); ctx.closePath(); paint('#e2646f', 3.5); }
      else if (mood === 'sleep') oval(0, m + 5, 4 * w, 4, '#e2646f', 3);
      else stroke([[-8 * w, m], [-4 * w, m + 5], [0, m], [4 * w, m + 5], [8 * w, m]], 4);
    }
    ctx.restore();
  }

  /* ---------- 식당 ---------- */
  const WALL = [['#ffe9c9', '#ffdfb3', '#ff9fb0'], ['#dff1f5', '#cfe8ef', '#7ecbf0'], ['#f0e4f7', '#e5d5f0', '#b99be6'], ['#e3f2d3', '#d3e8bd', '#8cc56c']];
  function room(l, t, r, b, lv, floor, time) {
    const W = WALL[Math.floor((lv - 1) / 3) % WALL.length];
    ctx.fillStyle = W[0]; ctx.fillRect(l, t, r - l, floor - t);
    ctx.fillStyle = W[1]; for (let x = Math.floor(l / 60) * 60; x < r; x += 60) ctx.fillRect(x, t, 30, floor - t);
    for (const x of [150, 370]) { // 창문
      roundBox(x - 44, 176, 88, 92, 12, '#fffdf8', 4); roundBox(x - 35, 185, 70, 74, 8, '#bfe6f7', 3);
      oval(x - 12 + Math.sin(time * 0.3 + x) * 8, 210, 15, 8, '#fff', 0, 2); stroke([[x, 186], [x, 258]], 4); stroke([[x - 34, 222], [x + 34, 222]], 4);
    }
    for (let i = 0, x = Math.floor(l / 48) * 48; x < r; x += 48, i++) { // 깃발 줄
      stroke([[x, 128], [x + 24, 134], [x + 48, 128]], 3);
      poly([[x + 12, 131], [x + 36, 131], [x + 24, 154]], ['#ff9fb0', '#ffd86b', '#8fd3f5', '#b6e388'][((x / 48) % 4 + 4) % 4], 3, i);
    }
    ctx.fillStyle = '#e3b17c'; ctx.fillRect(l, floor - 16, r - l, b - floor + 16);
    ctx.fillStyle = '#d9a56e'; for (let y = floor + 14, i = 0; y < b; y += 34, i++) { ctx.fillRect(l, y, r - l, 3); for (let x = Math.floor(l / 120) * 120 + (i % 2) * 60; x < r; x += 120) ctx.fillRect(x, y - 34, 3, 34); }
    stroke([[l, floor - 16], [r, floor - 16]], 4);
  }

  // 주방 창구. busy: 접시를 올려 주는 중
  function kitchen(floor, t, busy) {
    roundBox(-14, floor - 214, 92, 112, 12, '#6d5560', 4);
    face(34, floor - 148 + Math.sin(t * 4) * 2 - busy * 5, 'penguin', { size: 0.66, mood: busy ? 'joy' : 'idle', t });
    roundBox(12, floor - 206 - busy * 5, 44, 26, 10, '#fff', 4); roundBox(17, floor - 186 - busy * 5, 34, 11, 3, '#fff', 4); // 요리사 모자
    roundBox(-20, floor - 114, 106, 16, 6, '#c98d5a', 4);
    roundBox(-20, floor - 98, 98, 84, 4, '#f0c592', 4); stroke([[4, floor - 82], [4, floor - 30]], 3, '#d9a56e'); stroke([[42, floor - 82], [42, floor - 30]], 3, '#d9a56e');
    for (let i = 0; i < 5; i++) poly([[-22 + i * 22, floor - 232], [i * 22, floor - 232], [i * 22, floor - 208], [-11 + i * 22, floor - 200], [-22 + i * 22, floor - 208]], i % 2 ? '#fff' : '#ff7a70', 3.4, i);
  }

  // 음식 한 접시. 접시 바닥 가운데가 (x, y)
  function dish(x, y, d, a = 0, size = 1) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(a); ctx.scale(size, size);
    if (d.gold) { ctx.globalAlpha *= 0.6; oval(0, -5, 31, 15, '#fff27a', 0, 2); ctx.globalAlpha /= 0.6; }
    const c = ['#ffb3c4', '#a5d6f2', '#c5e6a0', '#e0c8f5'][d.hue || 0];
    oval(0, 2, 25, 5.5, d.gold ? '#ffd23c' : '#fff', 3, 3);
    if (d.food === 'cake') { roundBox(-13, -10, 26, 11, 3, '#fff6e2', 2.8); stroke([[-12, -4], [12, -4]], 2.6, c); roundBox(-14, -12, 28, 5, 2.5, c, 2.6); dot(0, -13, 3.4, '#ff5d62'); }
    if (d.food === 'burger') { oval(0, -9, 15, 6, '#e8a55c', 2.8, 2); stroke([[-14, -4], [-7, -2], [0, -4], [7, -2], [14, -4]], 3, '#79c05b'); roundBox(-14, -3, 28, 4.5, 2, '#9a5a3c', 2.4); }
    if (d.food === 'pudding') { poly([[-9, -13], [9, -13], [14, 0], [-14, 0]], '#ffe08a', 2.8, 2); poly([[-9, -13], [9, -13], [11, -8], [4, -6], [0, -9], [-5, -6], [-11, -8]], '#b0683a', 2.4, 3); }
    if (d.food === 'sushi') for (const s of [-9, 9]) { roundBox(s - 8, -7, 16, 8, 3, '#fff', 2.6); roundBox(s - 9, -11, 18, 6, 3, s < 0 ? '#ff9a7a' : '#ffd86b', 2.6); }
    if (d.food === 'pancake') { [[0, -1], [0, -5], [0, -9]].forEach(([p, q]) => oval(p, q, 15, 3.6, '#e9b26c', 2.4, q)); roundBox(-4, -14, 8, 5, 1.5, '#fff2a8', 2.2); }
    if (d.food === 'soup') { ctx.beginPath(); ctx.moveTo(-16, -9); ctx.quadraticCurveTo(-12, 2, 0, 2); ctx.quadraticCurveTo(12, 2, 16, -9); ctx.closePath(); paint(c, 2.8); oval(0, -9, 16, 4, '#ffb35c', 2.6, 4); }
    ctx.restore();
  }

  // 발밑 가운데가 (x, y). tray: 쟁반 높이, step: 걸음(0~), tilt: 몸 기울기
  function bear(x, y, tray, { step = 0, run = 0, tilt = 0, mood = 'idle', t = 0, look = 0, tip = 0 } = {}) {
    ctx.save();
    dot(x, y + 3, 36, 'rgba(91,58,50,.2)', 7);
    ctx.translate(x, y); ctx.rotate(tilt);
    const f = PALS.bear.fur, s = Math.sin(step), bob = -Math.abs(Math.cos(step)) * 4 * run, low = tip * 6;
    for (const d of [-1, 1]) oval(d * 13 + s * d * 9 * run, -4 - Math.max(0, s * d) * 7 * run, 11, 7, f, 4, d + 3);
    oval(0, -26 + bob + low, 25, 23, f, 4, 5);
    roundBox(-17, -32 + bob + low, 34, 25, 8, '#fff', 3.4); heart(0, -19 + bob + low, 5, '#ff8fa3', 2);
    for (const d of [-1, 1]) { const P = [[d * 20, -34 + bob + low], [d * 33, -62 + bob], [d * 25, -tray + 6]]; stroke(P, 14); stroke(P, 7, f); }
    face(0, -62 + bob + low, 'bear', { size: 0.6, mood, t, look });
    poly([[-9, -44 + bob + low], [0, -39 + bob + low], [9, -44 + bob + low], [9, -34 + bob + low], [0, -39 + bob + low], [-9, -34 + bob + low]], '#ff7a70', 2.8, 4);
    roundBox(-38, -tray + 1, 76, 8, 4, '#c98d5a', 3.6);
    ctx.restore();
    if (mood === 'wow') for (let i = 0; i < 3; i++) { const k = (t * 2 + i / 3) % 1; ctx.globalAlpha = 1 - k; oval(x + (i - 1) * 24 + (i - 1) * k * 16, y - 92 - k * 14, 3.6, 5.4, '#8fd3f5', 2); ctx.globalAlpha = 1; }
  }

  // 앞쪽 식탁과 손님. q: 기다린 정도(1 → 0)
  function table(x, y, g, { q = 1, mood = 'idle', t = 0, slide = 0, hop = 0 } = {}) {
    if (g) {
      ctx.save(); ctx.globalAlpha = 1 - slide * 0.9;
      face(x + slide * 40, y - 26 + slide * 40 - hop, g.kind, { size: 0.68, mood, t, look: 0 });
      ctx.restore();
    }
    dot(x, y + 62, 48, 'rgba(91,58,50,.18)', 8);
    roundBox(x - 9, y + 12, 18, 46, 4, '#b98357', 4);
    oval(x, y + 6, 50, 15, '#fffaf0', 4, 6);
    ctx.setLineDash([6, 7]); ctx.beginPath(); ctx.ellipse(x, y + 5, 41, 10, 0, 0, TAU); ctx.lineWidth = 2.4; ctx.strokeStyle = '#ff9fb0'; ctx.stroke(); ctx.setLineDash([]);
    if (!g) return;
    g.got.forEach((d, i) => dish(x + (i % 2 ? 17 : -17) * (g.got.length > 1 ? 1 : 0), y + 4 - Math.floor(i / 2) * 11, d, 0, 0.72));
    if (g.gone) return;
    const n = g.want - g.got.length;
    roundBox(x + 17, y - 74, 44, 32, 11, '#fff', 3.6); // 남은 주문
    oval(x + 29, y - 55, 8, 3, '#fff', 2.4, 3); oval(x + 29, y - 59, 6, 4, '#ffb35c', 2.2, 2);
    ctx.font = '900 21px "Jua","Malgun Gothic",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK; ctx.fillText(n, x + 48, y - 57);
    roundBox(x - 34, y + 26, 68, 13, 6, '#fffdf8', 3.4);
    ctx.fillStyle = q > 0.5 ? '#8ccf5e' : q > 0.25 ? '#ffc93c' : '#ff6a60'; ctx.fillRect(x - 30, y + 29.5, 60 * q, 6);
  }

  function cat(x, y, t, awake, dir) {
    ctx.save();
    ctx.translate(x, y); if (awake) ctx.scale(dir, 1);
    dot(0, 4, 32, 'rgba(91,58,50,.18)', 6);
    if (!awake) {
      const b = Math.sin(t * 2.4) * 1.4;
      stroke([[24, -6], [36, -2], [30, 4], [8, 4]], 11); stroke([[24, -6], [36, -2], [30, 4], [8, 4]], 5, '#9aa3b5');
      oval(4, -11 - b / 2, 27, 14 + b, '#9aa3b5', 4, 2); [[4, -23], [14, -21]].forEach(([p, q]) => stroke([[p, q - b], [p + 2, q + 9]], 4, '#6f7a90'));
      face(-19, -11, 'gray', { size: 0.42, mood: 'sleep', t });
      for (let i = 0; i < 2; i++) { const k = (t * 0.6 + i * 0.5) % 1; ctx.globalAlpha = 1 - k; text('z', -30 - k * 10, -28 - k * 24, 13 + k * 8, '#fff'); ctx.globalAlpha = 1; }
    } else {
      const s = Math.sin(t * 26) * 8;
      stroke([[-22, -20], [-36, -36], [-32, -46]], 11); stroke([[-22, -20], [-36, -36], [-32, -46]], 5, '#9aa3b5');
      [[-14, s], [-4, -s], [10, s], [20, -s]].forEach(([p, q]) => { stroke([[p, -12], [p + q, 1]], 10); stroke([[p, -12], [p + q, 1]], 4.6, '#9aa3b5'); });
      oval(0, -19, 26, 12, '#9aa3b5', 4, 2); face(24, -30, 'gray', { size: 0.44, mood: 'wow', t });
    }
    ctx.restore();
  }

  function fan(x, y, t, on, dir) { // 벽에 달린 선풍기
    roundBox(x - 5, y, 10, 44, 3, '#dfe6ee', 3.4);
    oval(x, y, 27, 27, '#f4f9fc', 4, 3);
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + t * (on ? 26 : 5); ctx.save(); ctx.translate(x, y); ctx.rotate(a); oval(11, 0, 10, 6, '#8fd3f5', 2.8, i); ctx.restore(); }
    dot(x, y, 4.5, INK);
    if (!on) text('!', x, y - 40, 34, '#ff7a70');
  }

  window.Draw = {
    PALS,
    begin(c, t, ratio = 1) { ctx = c; boil = Math.floor(t * 7); dpr = ratio; },
    paint, oval, poly, stroke, text, roundBox, heart, star, dot, face, room, kitchen, dish, bear, table, cat, fan,
  };
})();
