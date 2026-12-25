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

  /* ---------- 밤 숲. 길은 pts를 따라 그린다 ---------- */
  const WOOD = [['#b9dc9a', '#a7ce86', '#efd9a8'], ['#a9d6b8', '#96c8a6', '#ecd8b4'], ['#d3d490', '#c2c47d', '#f1ddb0'], ['#a8c6dd', '#95b6d0', '#e3dcc6']];
  function wood(l, t, r, b, n, pts, time, fade) {
    const S = WOOD[n % WOOD.length];
    ctx.fillStyle = S[0]; ctx.fillRect(l, t, r - l, b - t);
    ctx.beginPath(); for (let y = Math.floor(t / 52) * 52, j = 0; y < b; y += 52, j++) for (let x = Math.floor(l / 88) * 88 + (j % 2) * 44; x < r; x += 88) { const q = x + Math.sin(x + j * 5) * 14; ctx.moveTo(q - 6, y); ctx.lineTo(q - 3, y + 7); ctx.lineTo(q, y - 2); ctx.lineTo(q + 3, y + 7); ctx.lineTo(q + 6, y); }
    ctx.lineWidth = 3; ctx.strokeStyle = S[1]; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke();
    const p = pts.slice(); p[0] = [p[0][0] < 0 ? Math.min(-40, l) : Math.max(520, r), p[0][1]];
    ctx.globalAlpha = fade; stroke(p, 50); stroke(p, 42, S[2]); ctx.setLineDash([3, 26]); ctx.lineDashOffset = -time * 26; stroke(p, 5, 'rgba(91,58,50,.28)'); ctx.setLineDash([]); ctx.globalAlpha = 1; // 점선이 흐르는 쪽이 도둑이 오는 쪽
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
  const eyes = (y, d = 8, s = 1) => { for (const q of [-1, 1]) { dot(q * d, y, 3.2 * s, INK, 4.2 * s); dot(q * d + 1, y - 1.6, 1.2 * s, '#fff'); dot(q * (d + 6), y + 6, 3.6, 'rgba(255,100,115,.5)', 2.6); } };
  const smile = y => stroke([[-4, y], [-2, y + 2.4], [0, y], [2, y + 2.4], [4, y]], 2.6);
  const ART = {
    stump() { dot(0, 14, 25, 'rgba(60,45,30,.2)', 8); smooth([[-21, -2], [-22, 14], [-12, 19], [12, 19], [22, 14], [21, -2]]); paint('#c18e5f', 3.4); oval(0, -3, 21, 10, '#ecca98', 3.4, 2); oval(0, -3, 12, 5.4, null, 2, 1); oval(0, -3, 4.6, 2, null, 2, 1); },
    squirrel() { smooth([[10, 16], [27, 14], [33, -8], [24, -26], [10, -22], [14, -8]]); paint('#d98548', 3.6); stroke([[17, 9], [24, -4], [19, -17]], 3, '#f3b27c'); oval(0, 11, 14, 12, '#e79a5a', 3.6, 1); dot(0, 14, 8, '#fff2dc', 7); for (const d of [-1, 1]) poly([[d * 14, -13], [d * 15, -31], [d * 4, -20]], '#e79a5a', 3.6, d + 2); oval(0, -7, 19, 16, '#e79a5a', 3.6, 2); dot(0, 0, 10, '#fff2dc', 7); eyes(-9); dot(0, -3, 2.4, INK, 1.8); smile(0); },
    owl() { for (const d of [-1, 1]) poly([[d * 17, -14], [d * 19, -31], [d * 5, -21]], '#8f79b8', 3.6, d + 2); oval(0, 0, 21, 23, '#8f79b8', 3.6, 1); dot(0, 11, 13, '#e6dbf6', 10); for (const d of [-1, 1]) { oval(d * 8.5, -7, 9.5, 9.5, '#fff', 3.2, d + 3); dot(d * 8, -7, 4, INK, 5); dot(d * 8 + 1, -9, 1.5, '#fff'); oval(d * 21, 6, 5, 11, '#77619f', 3.2, d); } poly([[-4, -2], [4, -2], [0, 6]], '#ffb52e', 2.8, 1); },
    hedgehog() { const p = []; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, r = i % 2 ? 22 : 30; p.push([Math.cos(a) * r, -2 + Math.sin(a) * r * 0.92]); } poly(p, '#8a6655', 3.6, 1); oval(0, 4, 18, 16, '#f7dcb8', 3.4, 2); eyes(1); dot(0, 7, 3.4, INK, 2.6); smile(11); },
    rabbit() { for (const d of [-1, 1]) { oval(d * 8, -27, 6, 14, '#fff', 3.6, d + 2); dot(d * 8, -26, 2.6, '#ffc0cb', 9); } oval(0, 12, 14, 11, '#fff', 3.6, 1); oval(0, -5, 19, 16, '#fff', 3.6, 2); for (const q of [-1, 1]) { stroke([[q * 8 - 4, -8], [q * 8, -5], [q * 8 + 4, -8]], 3.2); dot(q * 14, -1, 3.8, 'rgba(255,100,115,.5)', 2.8); } dot(0, -2, 2.4, '#ff8a92', 1.8); smile(1); },
    raccoon() { oval(18, 10, 10, 6, '#8e8794', 3.2, 1); stroke([[16, 5], [16, 15]], 4); oval(0, 10, 13, 11, '#a59eab', 3.6, 2); for (const d of [-1, 1]) oval(d * 14, -19, 6, 6, '#8e8794', 3.4, d + 2); oval(0, -6, 20, 16, '#c0bac6', 3.6, 3); for (const d of [-1, 1]) { ctx.save(); ctx.translate(d * 9, -7); ctx.rotate(d * 0.35); dot(0, 0, 8.6, '#5a5262', 6); ctx.restore(); dot(d * 8, -7, 3, '#fff', 3.6); dot(d * 8, -7, 1.8, INK, 2.4); } dot(0, 1, 6, '#f2eef4', 4.4); dot(0, -1, 2.6, INK, 2); },
    weasel() { smooth([[-16, 14], [-20, -4], [-12, -20], [0, -24], [12, -20], [20, -4], [16, 14], [0, 18]]); paint('#e0a25f', 3.6); dot(0, 8, 10, '#fff2dc', 9); for (const d of [-1, 1]) oval(d * 11, -20, 5, 5, '#e0a25f', 3.2, d + 2); for (const q of [-1, 1]) { stroke([[q * 11, -12], [q * 5, -9]], 3); dot(q * 7, -6, 2.6, INK, 3.4); } dot(0, 0, 2.4, INK, 1.9); smile(3); },
    badger() { oval(0, 6, 24, 17, '#77717e', 3.6, 1); for (const d of [-1, 1]) oval(d * 15, -18, 6, 6, '#5a5262', 3.4, d + 2); oval(0, -5, 20, 17, '#fff', 3.6, 2); for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(d * 9, -7, 5, 14, d * 0.2, 0, TAU); ctx.fillStyle = '#4d4655'; ctx.fill(); dot(d * 9, -6, 2.8, '#fff', 3.4); dot(d * 9, -6, 1.6, INK, 2.2); } dot(0, 4, 4, INK, 3); },
    mole() { oval(0, 0, 18, 19, '#7b6a78', 3.6, 1); for (const d of [-1, 1]) { oval(d * 17, 7, 7, 8, '#ffbcae', 3.2, d + 2); dot(d * 7, -7, 2, INK); } oval(0, 0, 7, 5, '#ff9fb0', 3, 2); smile(8); },
    dirt() { smooth([[-22, 13], [-13, -2], [0, -9], [13, -2], [22, 13], [0, 17]]); paint('#b98a5e', 3.4); dot(-6, 5, 2.4, '#8a6040'); dot(7, 8, 2.4, '#8a6040'); },
    bear() { for (const d of [-1, 1]) { oval(d * 17, -23, 8, 8, '#93664b', 3.6, d + 2); dot(d * 17, -23, 4, '#d9a587'); } oval(0, 9, 25, 18, '#a87556', 3.6, 1); oval(0, -7, 24, 20, '#a87556', 3.6, 2); dot(0, 1, 11, '#ecc9a5', 8); for (const q of [-1, 1]) { stroke([[q * 15, -17], [q * 6, -13]], 3.4); dot(q * 9, -8, 3, INK, 3.8); } dot(0, -2, 4.4, INK, 3.2); stroke([[-4, 5], [0, 3], [4, 5]], 2.8); },
    acorn() { smooth([[-11, -3], [-10, 8], [0, 18], [10, 8], [11, -3]]); paint('#e8a75c', 3.6); dot(-4, 4, 2.4, 'rgba(255,255,255,.6)', 4); smooth([[-14, -2], [-12, -12], [0, -16], [12, -12], [14, -2], [0, 1]]); paint('#94623f', 3.6); stroke([[0, -15], [2, -21]], 4); },
  };
  // 동물과 도토리 그림. size: 1이면 60px 칸
  const pic = (name, x, y, size = 1, rot = 0, dir = 1) => { ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1); sprite(name, 0, 0, 62 * size, (a, b, s) => { ctx.save(); ctx.scale(s / 62, s / 62); ART[name](); ctx.restore(); }, rot); ctx.restore(); };

  function friend(x, y, f, { t = 0, act = 9, sq = 0, lift = 0 } = {}) {
    const s = 0.9 + f.tier * 0.075, q = Math.max(0, 1 - act / 0.18), bob = Math.sin(t * 3 + x) * 1.5;
    dot(x, y + 12, 18 * s, 'rgba(60,45,30,.25)', 5);
    ctx.save(); ctx.translate(x + q * 5 * f.look, y - 6 - bob - lift); ctx.scale(1 + sq - q * 0.08, 1 - sq + q * 0.12);
    pic(f.kind, 0, 0, s, q * 0.16, f.look < 0 ? -1 : 1);
    if (f.tier >= 4) poly([[-12, -25 * s], [-14, -39 * s], [-6, -32 * s], [0, -42 * s], [6, -32 * s], [14, -39 * s], [12, -25 * s]], f.tier > 4 ? '#ff9ecb' : '#ffd95a', 3, 2);
    ctx.restore();
    for (let i = 0; i < f.tier; i++) star(x + (i - (f.tier - 1) / 2) * 12, y + 23, 7.5, '#ffd95a', 2.6);
  }
  function thief(o, t, hidden) {
    const k = o.r / 17 * (o.kind === 'weasel' ? 1.05 : o.kind === 'bear' ? 0.95 : 0.92), hop = Math.abs(Math.sin(t * 9 + o.id)) * (o.loot ? 7 : 4);
    if (hidden) { pic('dirt', o.x + Math.sin(t * 30) * 1.2, o.y + 3, 0.85); return; }
    dot(o.x, o.y + o.r * 0.9, o.r, 'rgba(60,45,30,.25)', 5);
    if (o.slow > 0) { ctx.globalAlpha = 0.8; text('z', o.x + o.r, o.y - o.r - 8 + Math.sin(t * 4) * 3, 16, '#d6e8ff'); ctx.globalAlpha = 1; }
    pic(o.kind, o.x, o.y - 4 - hop, k * (o.hit > 0 ? 1.12 : 1), Math.sin(t * 9 + o.id) * 0.1, o.dir < 0 ? -1 : 1);
    if (o.loot) for (let i = 0; i < Math.min(3, o.loot); i++) pic('acorn', o.x - 10 + i * 10, o.y - o.r * 1.75 - hop, 0.5);
    if (o.hp < o.max) { const w = o.r * 2; roundBox(o.x - w / 2, o.y + o.r + 1, w, 7, 3, '#fff', 2.4); ctx.fillStyle = '#ff7a66'; ctx.fillRect(o.x - w / 2 + 1.5, o.y + o.r + 2.5, (w - 3) * Math.max(0, o.hp / o.max), 4); }
  }
  // 도토리 더미
  function pile(x, y, n, t, shake) {
    dot(x, y + 20, 44, 'rgba(60,45,30,.25)', 9);
    const k = Math.min(12, n); let i = 0;
    for (let row = 0; row < 3 && i < k; row++) for (let c = 0; c < 5 - row && i < k; c++, i++) pic('acorn', x + (c - (4 - row) / 2) * 16 + Math.sin(t * 40 + i) * shake * 3, y + 12 - row * 13, 0.62, (c - 2) * 0.08);
    text(String(n), x, y + 32, 24, n < 5 ? '#ff9fa0' : '#fff27a');
  }

  window.Draw = {
    begin(c, t, ratio = 2) { ctx = c; boil = Math.floor(t * 7); dpr = ratio; },
    paint, oval, poly, stroke, text, roundBox, heart, star, dot, wood, pic, friend, thief, pile,
  };
})();
