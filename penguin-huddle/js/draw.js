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
  const SKY = [['#c9dcf2', '#eef6fd'], ['#b9cdee', '#e4eefb'], ['#c6c4ec', '#eae9fa'], ['#a9c3e0', '#dbe9f6']];
  function ice(l, t, r, b, night, dawn, time) {
    const S = SKY[(night - 1) % 4]; ctx.fillStyle = S[0]; ctx.fillRect(l, t, r - l, b - t);
    if (dawn > 0) { ctx.globalAlpha = dawn; ctx.fillStyle = '#ffdcb8'; ctx.fillRect(l, t, r - l, b - t); dot(240, 118, 62, '#fff2c9'); dot(240, 118, 42, '#ffd95a'); ctx.globalAlpha = 1; }
    oval(240, 344, 222, 196, S[1], 4, 1); ctx.beginPath(); ctx.ellipse(240, 340, 200, 174, 0, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(120,160,205,.35)'; ctx.stroke();
    for (const [x, y, w] of [[70, 262, 26], [402, 420, 30], [130, 486, 22], [352, 200, 22]]) stroke([[x, y], [x + w, y - 5]], 3, 'rgba(120,160,205,.45)');
  }
  // 눈보라. from: 불어오는 쪽
  function snow(l, t, r, b, from, power, time) {
    const w = r - l + 120, h = b - t + 120, dx = -Math.cos(from), dy = -Math.sin(from), v = 150 * power;
    ctx.beginPath(); for (let i = 0; i < 46 * Math.min(1.7, power); i++) { const x = l - 60 + ((((i * 137.5 + dx * v * time * (0.7 + (i % 5) * 0.12)) % w) + w) % w), y = t - 60 + ((((i * 89.3 + dy * v * time * (0.7 + (i % 5) * 0.12) + 12 * time) % h) + h) % h), k = 9 + (i % 4) * 5 * power; ctx.moveTo(x, y); ctx.lineTo(x - dx * k, y - dy * k); }
    ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.stroke();
  }
  // 바람을 부는 구름
  function cloud(from, next, power, time) {
    const x = 240 + Math.cos(from) * 208, y = 334 + Math.sin(from) * 206, dir = Math.cos(from) > 0 ? -1 : 1, s = (next ? 0.8 + Math.sin(time * 14) * 0.06 : 1 + Math.sin(time * 6) * 0.03) * (power > 1.2 ? 1.25 : 1);
    ctx.save(); ctx.globalAlpha = next ? 0.6 : 1; ctx.translate(x, y); ctx.scale(s, s);
    ctx.beginPath(); ctx.arc(-24, 6, 17, 0, TAU); ctx.arc(24, 6, 17, 0, TAU); ctx.arc(-8, -12, 19, 0, TAU); ctx.arc(13, -9, 17, 0, TAU); ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = power > 1.2 ? '#b8c3e6' : '#fff'; ctx.fill(); ctx.fillRect(-24, -2, 48, 25); stroke([[-24, 23], [24, 23]], 4);
    ctx.scale(dir, 1); for (const q of [-4, 14]) stroke([[q - 4, -6], [q + 4, -4]], 3.4); oval(8, 9, 6, 6, '#8fb3dc', 3, 1); for (const q of [-13, 25]) dot(q, 5, 4.4, 'rgba(255,100,115,.45)', 3); ctx.restore();
    if (next) text('!', x, y - 42, 34, '#ff9fa0');
  }

  const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - k) + parseInt(b.substr(i, 2), 16) * k).toString(16).padStart(2, '0')).join('');
  // lv: 식은 정도 0(따뜻)~4(꽁꽁)
  function bird(lv, baby, frozen, joy) {
    const c = lv / 4, coat = mix(baby ? '#a9a6b8' : '#5c6480', '#7fb0e6', c * 0.85), belly = mix('#ffffff', '#cfe6ff', c);
    for (const q of [-1, 1]) oval(q * 9, 25, 8, 4.6, '#ffb03c', 3.2, q + 2);
    for (const q of [-1, 1]) { ctx.save(); ctx.translate(q * 21, 4); ctx.rotate(q * (joy ? -2.2 : lv > 2 ? 0.05 : -0.35)); oval(0, 7, 6, 13, coat, 3.4, q + 2); ctx.restore(); }
    oval(0, 0, 23, 26, coat, 3.8, 1); oval(0, 8, 15, 16, belly, 0, 2); for (const q of [-1, 1]) dot(q * 7, -7, 9, belly, 10);
    for (const q of [-1, 1]) {
      if (joy) stroke([[q * 8 - 4, -6], [q * 8, -10], [q * 8 + 4, -6]], 3); else if (lv >= 4) { stroke([[q * 8 - 4, -10], [q * 8 + 4, -4]], 3); stroke([[q * 8 + 4, -10], [q * 8 - 4, -4]], 3); } else { dot(q * 8, -7, 3, INK, lv > 2 ? 2.4 : 4); dot(q * 8 + 1, -8.6, 1.1, '#fff'); if (lv > 2) stroke([[q * 12, -12], [q * 5, -14]], 2.6); }
      dot(q * 14, 0, 3.8, lv > 2 ? 'rgba(90,140,230,.5)' : 'rgba(255,100,115,.55)', 2.8);
    }
    poly([[-5, -3], [5, -3], [0, 4]], '#ffb03c', 2.8, 1); if (lv > 2) stroke([[-5, 10], [-2, 8], [1, 10], [4, 8]], 2.4);
    if (baby) { stroke([[-3, -24], [-5, -31]], 3); stroke([[2, -24], [4, -31]], 3); }
    else if (lv < 1) { smooth([[-19, 13], [0, 19], [19, 13], [18, 20], [0, 26], [-18, 20]]); paint('#ff8a92', 3); }
    if (frozen) { ctx.globalAlpha = 0.62; roundBox(-28, -32, 56, 62, 10, '#a9dcfb', 0); ctx.globalAlpha = 1; roundBox(-28, -32, 56, 62, 10, null, 4); stroke([[-20, -22], [-20, -6]], 5, 'rgba(255,255,255,.9)'); stroke([[-12, -24], [-8, -24]], 5, 'rgba(255,255,255,.9)'); }
  }
  function penguin(x, y, b, { t = 0, lift = 0, joy = false, hot = false, thaw = 0 } = {}) {
    const lv = b.ice ? 4 : b.warm > 0.7 ? 0 : b.warm > 0.5 ? 1 : b.warm > 0.38 ? 2 : 3, s = b.baby ? 0.86 : 1.06, shake = b.ice ? 0 : lv === 3 ? Math.sin(t * 55 + b.id) * (b.warm < 0.15 ? 2.6 : 1.6) : 0, hop = joy ? Math.abs(Math.sin(t * 7 + b.id)) * 12 : 0;
    dot(x, y + 25 * s, 21 * s, 'rgba(70,95,140,.28)', 6);
    if (hot) { ctx.globalAlpha = 0.45 + Math.sin(t * 10) * 0.2; dot(x, y, 37, '#ff9a8a'); ctx.globalAlpha = 1; }
    sprite('p' + lv + (b.baby ? 'b' : '') + (b.ice ? 'i' : '') + (joy ? 'j' : ''), x + shake, y - lift - hop, 74 * s, (a, c, z) => { ctx.save(); ctx.scale(z / 74, z / 74); bird(lv, b.baby, b.ice, joy); ctx.restore(); }, Math.sin(t * 2 + b.id) * 0.03);
    const k = b.ice ? thaw : b.warm; if (!joy) { roundBox(x - 18, y + 28 * s, 36, 8, 4, '#fff', 2.6); if (k > 0.06) { ctx.fillStyle = b.ice ? '#8fd3fa' : lv > 2 ? '#6f9ff0' : lv > 0 ? '#ffc46b' : '#ff8a7a'; ctx.fillRect(x - 16, y + 28 * s + 2, 32 * k, 4); } }
  }

  window.Draw = {
    begin(c, t, ratio = 2) { ctx = c; boil = Math.floor(t * 7); dpr = ratio; },
    now: () => ctx,
    paint, oval, poly, stroke, text, roundBox, heart, star, dot, ice, snow, cloud, penguin,
  };
})();
