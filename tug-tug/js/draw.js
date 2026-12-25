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
    raccoon() { oval(18, 10, 10, 6, '#8e8794', 3.2, 1); stroke([[16, 5], [16, 15]], 4); oval(0, 10, 13, 11, '#a59eab', 3.6, 2); for (const d of [-1, 1]) oval(d * 14, -19, 6, 6, '#8e8794', 3.4, d + 2); oval(0, -6, 20, 16, '#c0bac6', 3.6, 3); for (const d of [-1, 1]) { ctx.save(); ctx.translate(d * 9, -7); ctx.rotate(d * 0.35); dot(0, 0, 8.6, '#5a5262', 6); ctx.restore(); dot(d * 8, -7, 3, '#fff', 3.6); dot(d * 8, -7, 1.8, INK, 2.4); } dot(0, 1, 6, '#f2eef4', 4.4); dot(0, -1, 2.6, INK, 2); },
    weasel() { smooth([[-16, 14], [-20, -4], [-12, -20], [0, -24], [12, -20], [20, -4], [16, 14], [0, 18]]); paint('#e0a25f', 3.6); dot(0, 8, 10, '#fff2dc', 9); for (const d of [-1, 1]) oval(d * 11, -20, 5, 5, '#e0a25f', 3.2, d + 2); for (const q of [-1, 1]) { stroke([[q * 11, -12], [q * 5, -9]], 3); dot(q * 7, -6, 2.6, INK, 3.4); } dot(0, 0, 2.4, INK, 1.9); smile(3); },
    badger() { oval(0, 6, 24, 17, '#77717e', 3.6, 1); for (const d of [-1, 1]) oval(d * 15, -18, 6, 6, '#5a5262', 3.4, d + 2); oval(0, -5, 20, 17, '#fff', 3.6, 2); for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(d * 9, -7, 5, 14, d * 0.2, 0, TAU); ctx.fillStyle = '#4d4655'; ctx.fill(); dot(d * 9, -6, 2.8, '#fff', 3.4); dot(d * 9, -6, 1.6, INK, 2.2); } dot(0, 4, 4, INK, 3); },
    mole() { oval(0, 0, 18, 19, '#7b6a78', 3.6, 1); for (const d of [-1, 1]) { oval(d * 17, 7, 7, 8, '#ffbcae', 3.2, d + 2); dot(d * 7, -7, 2, INK); } oval(0, 0, 7, 5, '#ff9fb0', 3, 2); smile(8); },
    bear() { for (const d of [-1, 1]) { oval(d * 17, -23, 8, 8, '#93664b', 3.6, d + 2); dot(d * 17, -23, 4, '#d9a587'); } oval(0, 9, 25, 18, '#a87556', 3.6, 1); oval(0, -7, 24, 20, '#a87556', 3.6, 2); dot(0, 1, 11, '#ecc9a5', 8); for (const q of [-1, 1]) { stroke([[q * 15, -17], [q * 6, -13]], 3.4); dot(q * 9, -8, 3, INK, 3.8); } dot(0, -2, 4.4, INK, 3.2); stroke([[-4, 5], [0, 3], [4, 5]], 2.8); },
    frog() { oval(0, 11, 17, 11, '#8fd07a', 3.6, 1); for (const q of [-1, 1]) oval(q * 15, 17, 8, 4.5, '#7cc068', 3.2, q + 2); for (const q of [-1, 1]) oval(q * 11, -19, 8, 8, '#8fd07a', 3.6, q + 3); oval(0, -5, 21, 15, '#8fd07a', 3.6, 2); for (const q of [-1, 1]) { dot(q * 11, -19, 5.4, '#fff'); dot(q * 11, -19, 3.2, INK, 3.8); dot(q * 11 + 1, -21, 1.2, '#fff'); dot(q * 15, -2, 3.6, 'rgba(255,100,115,.5)', 2.6); } stroke([[-8, 0], [-4, 3], [0, 4], [4, 3], [8, 0]], 2.8); dot(0, 13, 9, '#e4f6d3', 6); },
  };
  const SIZE = { squirrel: 1.05, rabbit: 1.05, frog: 1.05, raccoon: 1.1, weasel: 1.1, mole: 1.1, badger: 1.35, bear: 1.9 };
  // 발이 (x, y)에 닿게 그린다. lean: 기울기, puff: 숨을 들이쉰 정도
  function animal(name, x, y, { lean = 0, puff = 0, dir = 1, hop = 0, mud = 0, down = false, t = 0 } = {}) {
    const s = SIZE[name], foot = 19 * s;
    if (mud < 0.5) dot(x, y + 2, 22 * s, 'rgba(80,60,40,.25)', 6);
    ctx.save(); ctx.translate(x, y - hop + mud * 16); ctx.rotate(down ? 0 : lean); ctx.scale(dir * (1 + puff * 0.2), 1 + puff * 0.16);
    if (down) { ctx.translate(0, -15 * s); ctx.rotate(-1.35); sprite(name, 0, 0, 62 * s, D(name)); } else sprite(name, 0, -foot, 62 * s, D(name));
    ctx.restore();
    if (mud > 0) for (let i = 0; i < 4; i++) dot(x + (i - 1.5) * 11 * s, y - 14 * s + (i % 2) * 13 * s, 6 * s * mud, '#8a5f3f', 5 * s * mud);
    if (down) for (let i = 0; i < 3; i++) star(x + Math.cos(t * 5 + i * 2.1) * 24, y - 44 * s + Math.sin(t * 5 + i * 2.1) * 7, 7, '#ffd95a', 2.4);
  }
  const D = name => (a, b, s) => { ctx.save(); ctx.scale(s / 62, s / 62); ART[name](); ctx.restore(); };

  const SKY = [['#cfeaf7', '#bfe3a4', '#a5d189'], ['#ffe3cf', '#e2d694', '#cfc27c'], ['#dcd6f5', '#b3d6b5', '#9cc6a0'], ['#ffd9c0', '#e8bf86', '#d5a96f']];
  function field(l, t, r, b, lv, time) {
    const S = SKY[Math.floor((lv - 1) / 5) % 4];
    ctx.fillStyle = S[0]; ctx.fillRect(l, t, r - l, b - t);
    for (let i = 0; i < 4; i++) { const w = r - l + 200, x = l - 100 + (i * 270 + time * (6 + i * 2)) % w, y = 60 + (i * 71) % 130; ctx.beginPath(); ctx.arc(x - 26, y, 17, 0, TAU); ctx.arc(x, y - 9, 25, 0, TAU); ctx.arc(x + 27, y, 18, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fill(); }
    stroke([[l, 236], [r, 236]], 3); for (let x = Math.floor(l / 46) * 46, i = 0; x < r; x += 46, i++) { const c = ['#ff9aa5', '#ffd95a', '#8ec9f5', '#a5dc92'][((i % 4) + 4) % 4], y = 237; poly([[x, y], [x + 30, y], [x + 15, y + 26 + Math.sin(time * 3 + i) * 2]], c, 3, i % 5); } // 운동회 깃발
    ctx.beginPath(); ctx.moveTo(l, b); for (let x = l; x <= r + 24; x += 24) ctx.lineTo(x, 345 + Math.sin(x / 100) * 12); ctx.lineTo(r + 24, b); ctx.closePath(); ctx.fillStyle = S[1]; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = S[2]; ctx.fillRect(l, 455, r - l, b - 455);
    oval(240, 440, 74, 24, '#8a5f3f', 4, 1); oval(228, 435, 30, 7, '#a5764f', 0, 2); dot(272, 446, 7, '#a5764f', 3); dot(200, 447, 5, '#a5764f', 2.5);
  }
  // 줄. sag: 늘어진 정도
  function rope(x0, x1, y, sag, flag, t) {
    const p = []; for (let i = 0; i <= 18; i++) { const u = i / 18; p.push([x0 + (x1 - x0) * u, y + Math.sin(u * Math.PI) * sag + (sag < 2 ? Math.sin(t * 60 + i) * 0.7 : 0)]); }
    stroke(p, 12); stroke(p, 6, '#e8c48a'); const u = (flag - x0) / (x1 - x0), fy = y + Math.sin(u * Math.PI) * sag;
    poly([[flag - 4, fy], [flag + 4, fy], [flag + 13, fy + 30], [flag, fy + 23], [flag - 13, fy + 30]], '#ff6b57', 3.4, 1); oval(flag, fy, 8, 8, '#ff6b57', 3.4, 2);
  }

  window.Draw = {
    begin(c, t, ratio = 2) { ctx = c; boil = Math.floor(t * 7); dpr = ratio; },
    now: () => ctx,
    paint, oval, poly, stroke, text, roundBox, heart, star, dot, animal, field, rope,
  };
})();
