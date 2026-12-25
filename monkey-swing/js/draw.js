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
  function bend(x1, y1, x2, y2, x3, y3, width, color = INK) { // 휜 선
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(x2, y2, x3, y3);
    ctx.lineCap = 'round'; ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke();
  }
  const limb = (...a) => { bend(...a.slice(0, 6), a[6] + 5); bend(...a); }; // 테두리 있는 팔다리

  const FUR = [['#b9784a', '#f6d7ae'], ['#d9a05f', '#ffe9c9'], ['#8f7a78', '#ecdcd6'], ['#e08a55', '#ffe0c2']];

  function face(mood, r, t) {
    for (const d of [-1, 1]) {
      const x = d * r * 0.38, y = -r * 0.06;
      if (mood === 'joy') stroke([[x - r * 0.17, y + 1], [x, y - r * 0.16], [x + r * 0.17, y + 1]], r * 0.15);
      else if (mood === 'ouch') stroke([[x + d * r * 0.16, y - r * 0.18], [x - d * r * 0.14, y], [x + d * r * 0.16, y + r * 0.18]], r * 0.15);
      else { dot(x, y, r * 0.15, INK, r * (mood === 'wow' ? 0.24 : 0.19)); dot(x + r * 0.05, y - r * 0.08, r * 0.055, '#fff'); }
      dot(d * r * 0.62, r * 0.26, r * 0.15, 'rgba(255,110,110,.45)', r * 0.1);
    }
    if (mood === 'wow') oval(0, r * 0.42, r * 0.15, r * 0.2, '#e2646f', r * 0.1);
    else if (mood === 'ouch') stroke([[-r * 0.24, r * 0.46], [-r * 0.08, r * 0.34], [r * 0.08, r * 0.46], [r * 0.24, r * 0.34]], r * 0.12);
    else { ctx.beginPath(); ctx.moveTo(-r * 0.26, r * 0.28); ctx.quadraticCurveTo(0, r * (mood === 'joy' ? 0.85 : 0.6), r * 0.26, r * 0.28); ctx.closePath(); paint('#e2646f', r * 0.1); }
  }

  function head(r, fur, skin, mood, t) {
    const line = Math.max(2.4, r * 0.17);
    for (const d of [-1, 1]) { oval(d * r * 0.98, -r * 0.05, r * 0.42, r * 0.42, fur, line, 2); dot(d * r * 0.98, -r * 0.05, r * 0.22, skin); }
    oval(0, 0, r, r * 0.93, fur, line, 1);
    for (const d of [-1, 1]) dot(d * r * 0.34, -r * 0.1, r * 0.4, skin, r * 0.42);
    dot(0, r * 0.32, r * 0.66, skin, r * 0.42);
    face(mood, r, t);
  }

  // 손이 (0, 0). rot: 몸 기울기, tuck: 공중제비로 웅크린 정도, wave: 빈손 흔들기
  function monkey(x, y, { rot = 0, mood = 'happy', tuck = 0, wave = 0, t = 0, size = 1, hang = true } = {}) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(size, size);
    if (tuck) { ctx.translate(0, 40); ctx.rotate(rot); ctx.translate(0, -40); } else ctx.rotate(rot);
    const [fur, skin] = FUR[0], k = Math.sin(t * 9) * 4;
    limb(0, 66, 16, 84, 4 + k * 0.4, 92, 5, fur); // 꼬리
    for (const d of [-1, 1]) limb(d * 6, 60, d * (15 + tuck * 5), 68 - tuck * 12, d * (9 + k * d * 0.4), 80 - tuck * 18, 7, fur);
    oval(0, 53, 14, 16, fur, 3.4, 4); dot(0, 55, 8.5, skin, 10);
    if (hang) limb(-9, 47, -30, 26, 0, 2, 7, fur); else limb(-10, 48, -30, 50, -28, 26 + k, 7, fur);
    limb(10, 48, 29, 50 - wave * 14, 29, 38 - wave * 26 + k * wave, 7, fur);
    ctx.save(); ctx.translate(0, 27); ctx.rotate(-rot * 0.25 * (1 - tuck)); head(20, fur, skin, mood, t);
    bend(-3, -19, 0, -29, 7, -25, 3.4); ctx.restore();
    if (hang) oval(0, 0, 5.5, 6, skin, 2.6, 2);
    ctx.restore();
  }

  // 아기 원숭이: 머리 가운데가 (x, y). up: 위 친구 쪽으로 뻗은 손 방향
  function baby(x, y, look, { rot = 0, mood = 'happy', t = 0, size = 1, arms = 'up' } = {}) {
    const [fur, skin] = FUR[(look + 1) % 4], k = Math.sin(t * 10 + look) * 2;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale(size, size);
    for (const d of [-1, 1]) {
      if (arms === 'up') limb(d * 5, 7, d * 13, -4, d * 2.5, -15, 3.6, fur); else limb(d * 5, 9, d * 14, 8, d * 14, -1 + k * d, 3.6, fur);
      limb(d * 3, 15, d * 8, 18, d * 5 + k * 0.3, 22, 3.6, fur);
    }
    oval(0, 11, 7, 7.5, fur, 2.4, 3); dot(0, 12, 4, skin);
    head(10.5, fur, skin, mood, t);
    if (look === 1) { poly([[0, -10], [-7, -14], [-6, -6]], '#ff8fa3', 1.8, 1); poly([[0, -10], [7, -14], [6, -6]], '#ff8fa3', 1.8, 2); }
    if (look === 2) { bend(0, -9, 0, -15, 5, -17, 2.2, '#5f9a48'); oval(7, -17, 4.5, 2.6, '#8fd17a', 1.8); }
    if (look === 3) { roundBox(-8, -13, 16, 5, 2, '#7db8ff', 2); }
    ctx.restore();
  }

  function balloonBaby(x, y, look, t) {
    const s = Math.sin(t * 2.4 + x) * 3, c = ['#ff9fb0', '#ffd86b', '#a5d6f2', '#b9e6a0'][look];
    bend(x, y - 14 + s, x + 3, y - 24 + s, x, y - 34 + s, 2.2);
    oval(x, y - 50 + s, 15, 17, c, 3, look); dot(x - 5, y - 56 + s, 3.6, 'rgba(255,255,255,.75)', 5.5);
    poly([[x - 4, y - 31 + s], [x, y - 35 + s], [x + 4, y - 31 + s]], c, 2, 1);
    baby(x, y + s, look, { t, mood: 'happy', size: 1.18 });
  }

  function banana(x, y, t, size = 1) {
    ctx.save(); ctx.translate(x, y + Math.sin(t * 3 + x) * 3); ctx.rotate(Math.sin(t * 2 + x) * 0.15); ctx.scale(size, size);
    smooth([[-13, -8], [-9, -9], [-3, 1], [8, 1], [13, -7], [16, -4], [11, 9], [0, 13], [-10, 7]]); paint('#ffdd4a', 3);
    dot(-11.5, -8, 2.5, '#7d5a3a'); dot(14, -5, 2.3, '#7d5a3a');
    ctx.restore();
  }

  // 덩굴: 매단 곳 → 지나는 점 → 끝. glow: 공중제비 때, crack: 끊어지기 직전
  function vine(x, y, hx, hy, len, { home = false, glow = 0, crack = 0, t = 0, held = false } = {}) {
    const d = Math.hypot(hx - x, hy - y), left = Math.max(0, len - d), color = home ? '#ff9fb0' : crack ? '#c9a45c' : '#79b85a';
    const shake = crack ? Math.sin(t * 50) * 2 : 0, ex = hx + (held ? (hx - x) * 0.05 : 0), ey = hy + left;
    if (glow) { ctx.globalAlpha = 0.75; bend(x, y, (x + hx) / 2, (y + hy) / 2, hx, hy, 19, '#fff27a'); ctx.globalAlpha = 1; }
    for (const [w, c] of [[10, INK], [5, color]]) {
      bend(x + shake, y, (x + hx) / 2, (y + hy) / 2, hx, hy, w, c);
      if (left > 6) bend(hx, hy, ex, hy + left / 2, ex, ey, w, c);
    }
    for (let i = 1; i < 6; i++) { // 잎
      const k = i / 6; if (k * len > d) break;
      const px = x + (hx - x) * k, py = y + (hy - y) * k, s = i % 2 ? 1 : -1;
      ctx.save(); ctx.translate(px + s * 7, py); ctx.rotate(s * 0.5 + Math.sin(t * 2 + i) * 0.1); oval(0, 0, 8, 4.6, home ? '#ffd1dc' : crack ? '#e0c17c' : '#a5d977', 2.4, i); ctx.restore();
    }
    if (crack) { const n = crack === 1 ? 4 : 2; for (let i = 0; i < n; i++) stroke([[x - 7, y + 16 + i * 7], [x + 1, y + 13 + i * 7], [x + 7, y + 18 + i * 7]], 2.4, '#fff'); }
    if (!held) { oval(ex, ey, 9, 9, home ? '#fff' : '#ffd1dc', 3, 2); dot(ex, ey, 3.5, home ? '#ff8fa3' : '#ffc93c'); }
  }

  // 덩굴이 걸린 가지. 움직이는 덩굴은 애벌레가 끌고 다닌다
  function branch(x, y, wide, t) {
    if (wide) {
      bend(x - wide - 34, y - 8, x, y - 14, x + wide + 34, y - 8, 17); bend(x - wide - 34, y - 8, x, y - 14, x + wide + 34, y - 8, 11, '#b98055');
    } else { bend(x - 42, y - 16, x - 10, y - 12, x + 30, y - 6, 17); bend(x - 42, y - 16, x - 10, y - 12, x + 30, y - 6, 11, '#b98055'); }
  }
  function worm(x, y, t) {
    for (let i = 3; i >= 0; i--) oval(x - 15 + i * 10, y - 16 - Math.abs(Math.sin(t * 6 + i)) * 4, 8, 8, i % 2 ? '#ffd86b' : '#ffb27a', 2.8, i);
    const hy = y - 18 - Math.abs(Math.sin(t * 6 + 3)) * 4;
    for (const d of [-1, 1]) dot(x + 15 + d * 3, hy, 1.7, INK, 2.3);
  }

  function bee(x, y, t, angry) {
    const f = Math.sin(t * 60) * 0.5;
    for (const d of [-1, 1]) { ctx.save(); ctx.translate(x + 2, y - 14); ctx.rotate(d * (0.6 + f)); oval(0, -10, 7, 12, 'rgba(235,248,255,.9)', 2.4, 1); ctx.restore(); }
    poly([[x + 21, y - 4], [x + 32, y], [x + 21, y + 5]], '#fff', 2.6, 1);
    oval(x, y, 24, 19, '#ffd23c', 3.4, 3);
    ctx.save(); ctx.beginPath(); ctx.ellipse(x, y, 22, 17, 0, 0, TAU); ctx.clip(); ctx.fillStyle = INK; ctx.fillRect(x + 2, y - 20, 6, 40); ctx.fillRect(x + 13, y - 20, 5, 40); ctx.restore();
    for (const d of [0, 1]) { oval(x - 15 + d * 10, y - 4, 3.6, 4.4, '#fff', 0); dot(x - 16 + d * 10, y - 3, 2, INK, 2.6); }
    stroke([[x - 20, y - 12], [x - 13, y - 9]], 2.6); stroke([[x - 1, y - 12], [x - 7, y - 9]], 2.6);
    stroke([[x - 14, y + 7], [x - 10, y + 5], [x - 6, y + 7]], 2.4);
  }

  // 악어: up 0이면 눈만 내놓고 기다린다. soon: 곧 나온다
  function croc(x, water, up, soon, t, high) {
    const G = '#8cc76a', D = '#6faa50';
    if (up <= 0) {
      const w = soon ? Math.sin(t * 40) * 2 : 0;
      for (const d of [-1, 1]) { oval(x + w + d * 14, water - 4, 10, 10, G, 3.2, d + 2); oval(x + w + d * 14, water - 6, 5, 6, '#fff', 0); dot(x + w + d * 13, water - 6, 2.2, INK, 3.6); }
      if (soon) for (let i = 0; i < 4; i++) { const k = (t * 1.8 + i / 4) % 1; ctx.globalAlpha = 1 - k; oval(x - 30 + i * 20, water - k * 26, 5, 5, '#e9f8ff', 2); ctx.globalAlpha = 1; }
      return;
    }
    const y = water - high * up;
    ctx.save(); ctx.beginPath(); ctx.rect(x - 80, water - 400, 160, 425); ctx.clip(); // 물속은 안 보인다
    roundBox(x - 25, y + 44, 50, 240, 20, G, 4); oval(x, y + 150, 14, 88, '#dff0b8', 0);
    for (const d of [-1, 1]) { // 쩍 벌린 입
      ctx.save(); ctx.translate(x, y + 58); ctx.rotate(d * (0.16 + 0.3 * up));
      roundBox(-14 + d * 5, -66, 28, 74, 13, G, 4);
      for (let i = 0; i < 4; i++) poly([[-d * 8, -56 + i * 14], [-d * 17, -50 + i * 14], [-d * 8, -44 + i * 14]], '#fff', 2, i);
      dot(d * 9, -56, 2.4, INK);
      ctx.restore();
      oval(x + d * 21, y + 46, 9, 9, G, 3.2, d + 2); dot(x + d * 21, y + 45, 5, '#fff'); dot(x + d * 20, y + 45, 2.3, INK, 3.4);
    }
    dot(x, y + 60, 11, '#e2646f', 9);
    stroke([[x - 16, y + 84], [x + 16, y + 84]], 2.6, D); stroke([[x - 15, y + 104], [x + 15, y + 104]], 2.6, D);
    ctx.restore();
  }

  function hippo(x, water, dip, t) {
    const y = water - 14 + dip * 14 + Math.sin(t * 1.8 + x) * 2, C = '#c4aedb';
    for (const d of [-1, 1]) { oval(x + d * 24, y - 15, 7, 7, C, 3, d + 2); dot(x + d * 24, y - 15, 3, '#ffc4cf'); }
    oval(x, y + 8, 46 + dip * 8, 25 - dip * 7, C, 4, 3);
    for (const d of [-1, 1]) {
      if (dip > 0.1) stroke([[x + d * 15 - 5, y - 1], [x + d * 15, y - 5], [x + d * 15 + 5, y - 1]], 3); else { dot(x + d * 15, y - 2, 3.6, INK, 4.4); dot(x + d * 15 + 1.4, y - 3.6, 1.3, '#fff'); }
      dot(x + d * 8, y + 10, 3, '#8d76a8', 2.2); dot(x + d * 27, y + 7, 6, 'rgba(255,110,130,.4)', 4);
    }
  }

  function turtle(x, water, t) {
    const y = water - 4 + Math.sin(t * 6) * 2;
    oval(x + 38, y - 6, 12, 11, '#b9e6a0', 3.2, 2); dot(x + 42, y - 8, 2.2, INK, 3); stroke([[x + 38, y - 1], [x + 43, y - 1]], 2.2);
    for (const d of [-1, 1]) oval(x + d * 24, y + 8 + Math.sin(t * 12 + d) * 3, 11, 6, '#b9e6a0', 3, d + 2);
    ctx.beginPath(); ctx.arc(x, y + 4, 33, Math.PI, 0); ctx.closePath(); paint('#5fa56a', 4);
    [[-14, -10], [0, -19], [14, -10]].forEach(([a, b]) => dot(x + a, y + b, 5.5, '#8cc98a', 4.5));
  }

  // 집 나무. joy: 아기들이 막 도착했다, kids: 창문에 보일 아기 수
  function house(x, y, water, kids, joy, t) {
    const X = x + 78;
    poly([[X - 28, water + 24], [X - 18, y + 150], [X - 24, y - 60], [X + 34, y - 60], [X + 24, y + 150], [X + 36, water + 24]], '#b98055', 4, 3);
    stroke([[X + 4, y + 190], [X + 2, y + 250]], 4, '#9c6a43'); stroke([[X - 8, y + 300], [X - 8, y + 350]], 4, '#9c6a43');
    const hy = y + 40;
    roundBox(X - 66, hy + 92, 150, 14, 5, '#d9a566', 4);
    roundBox(X - 50, hy, 118, 94, 8, '#ffe3b0', 4);
    poly([[X - 68, hy + 6], [X + 9, hy - 56], [X + 86, hy + 6]], '#ff9fb0', 4, 2);
    oval(X + 9, hy + 50, 34, 32, '#7a5240', 4, 2);
    ctx.save(); ctx.beginPath(); ctx.ellipse(X + 9, hy + 50, 32, 30, 0, 0, TAU); ctx.clip();
    const n = Math.min(3, kids);
    for (let i = 0; i < n; i++) baby(X + 9 + (i - (n - 1) / 2) * 20, hy + 60 - Math.abs(Math.sin(t * 9 + i)) * 10 * Math.min(1, joy), i, { mood: 'joy', t, arms: 'wave' });
    ctx.restore();
    heart(X + 9, hy - 22, 10, '#fff', 3);
  }

  /* ---------- 배경: 멀수록 천천히 움직인다 ---------- */
  const SKY = [
    { sky: '#c9eef7', far: '#b4e2c4', mid: '#93cf9f', leaf: '#7cc06a', dark: '#5fa556', water: '#8fd3ea', deep: '#74bfdc', sun: '#fff3a8' },
    { sky: '#ffdcb8', far: '#f3bf9f', mid: '#d9a582', leaf: '#8dbb62', dark: '#6c9d50', water: '#aab6e6', deep: '#94a2da', sun: '#ff9b7a' },
    { sky: '#5d6aa8', far: '#52609a', mid: '#46568a', leaf: '#4d8a6a', dark: '#3c7058', water: '#4d6fae', deep: '#41609b', sun: '#fff6cf' },
  ];
  // l, r, t, b: 화면에 보이는 끝(세상 좌표), cam: 카메라 x
  function jungle(l, r, t, b, cam, lv, time, water) {
    const S = SKY[Math.floor((lv - 1) / 2) % 3], night = S === SKY[2];
    ctx.fillStyle = S.sky; ctx.fillRect(l, t, r - l, b - t);
    const sx = l + (r - l) * 0.72, sy = Math.max(t + 90, 130);
    dot(sx, sy, 62, 'rgba(255,255,255,.22)'); oval(sx, sy, 40, 40, S.sun, 0, 3);
    if (night) for (let i = 0; i < 26; i++) dot(l + (i * 137.5 % 1) + (i * 97) % (r - l), t + (i * 61) % (water - t - 120), 1.6 + Math.sin(time * 2 + i) * 0.7, '#fff6cf');
    const row = (speed, gap, fn) => { const off = cam * (1 - speed); for (let i = Math.floor((l - off) / gap) - 1; i * gap + off < r + gap; i++) fn(i * gap + off, i); };
    row(0.2, 190, (x, i) => { oval(x, water, 150, 150 + (i & 1) * 50, S.far, 0, i); });
    row(0.45, 170, (x, i) => { // 뒤쪽 나무
      ctx.fillStyle = S.mid; ctx.fillRect(x - 11, t, 22, water - t); const k = i & 1;
      oval(x, 205 + k * 60, 62, 40, S.mid, 0, i); oval(x + 38, 235 + k * 60, 44, 28, S.mid, 0, i + 1);
    });
    oval((l + r) / 2, water + 4, (r - l), 26, S.mid, 0);
    // 강
    ctx.fillStyle = S.water; ctx.fillRect(l, water, r - l, b - water);
    ctx.fillStyle = S.deep; if (b > water + 90) ctx.fillRect(l, water + 90, r - l, b - water - 90);
    row(1, 120, (x, i) => { const w = Math.sin(time * 1.6 + i) * 10; stroke([[x + w, water + 40], [x + w + 38, water + 40]], 4, 'rgba(255,255,255,.55)'); stroke([[x + 60 - w, water + 74], [x + 84 - w, water + 74]], 4, 'rgba(255,255,255,.4)');
      if (b > water + 130) { const f = i & 1 ? '#ffb27a' : '#ffd1dc', y = water + 150 + (i % 3 + 3) % 3 * 60, q = x + 40 + Math.sin(time * 0.8 + i) * 26; oval(q, y, 15, 9, f, 3, i); poly([[q + 13, y], [q + 25, y - 8], [q + 25, y + 8]], f, 3, i); dot(q - 7, y - 2, 1.8, INK); } });
    return S;
  }
  function canopy(l, r, t, S) { // 머리 위 나뭇잎
    ctx.fillStyle = S.dark; ctx.fillRect(l, t, r - l, Math.max(0, 14 - t));
    for (let i = Math.floor(l / 74) - 1; i * 74 < r + 74; i++) oval(i * 74, 16 + (i & 1) * 9, 56, 30, S.dark, 0, i);
    ctx.fillStyle = S.leaf; ctx.fillRect(l, t, r - l, Math.max(0, -6 - t));
    for (let i = Math.floor(l / 92) - 1; i * 92 < r + 92; i++) oval(i * 92 + 30, -4 + (i & 1) * 10, 64, 26, S.leaf, 0, i);
    // 위로 남는 곳은 겹겹이 쌓인 잎으로 채운다
    for (let y = -52, k = 0; y > t - 40; y -= 46, k++) for (let i = Math.floor(l / 92) - 1; i * 92 < r + 92; i++) bend(i * 92 + (k & 1) * 46 - 34, y - 6, i * 92 + (k & 1) * 46, y + 24, i * 92 + (k & 1) * 46 + 34, y - 6, 5, S.dark);
  }
  function waves(l, r, water, t, S) {
    ctx.beginPath(); ctx.moveTo(l, water + 60);
    for (let x = Math.floor(l / 30) * 30 - 30; x <= r + 30; x += 30) ctx.lineTo(x, water + Math.sin(x * 0.05 + t * 3) * 4);
    ctx.lineTo(r, water + 60); ctx.closePath(); ctx.fillStyle = S.water; ctx.fill();
    ctx.beginPath();
    for (let x = Math.floor(l / 30) * 30 - 30, i = 0; x <= r + 30; x += 30, i++) ctx[i ? 'lineTo' : 'moveTo'](x, water + Math.sin(x * 0.05 + t * 3) * 4);
    ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.stroke();
  }

  window.Draw = {
    begin(c, time, scale) { ctx = c; boil = Math.floor(time * 6) % 3; dpr = scale || dpr; },
    jungle, canopy, waves, monkey, baby, balloonBaby, banana, vine, branch, worm, bee, croc, hippo, turtle, house, bend, star, oval, stroke, poly, text, heart, roundBox,
  };
})();
