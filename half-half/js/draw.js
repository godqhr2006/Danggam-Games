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

  /* ---------- 간식: 좌표는 logic.js의 FOODS와 같다 ---------- */
  function outline(poly, hole, k = 1) {
    ctx.beginPath();
    for (const p of hole ? [poly, hole] : [poly]) {
      p.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](q[0] * (p === hole ? 2 - k : k), q[1] * (p === hole ? 2 - k : k)));
      ctx.closePath();
    }
  }
  // 직선 l에서 s쪽만 보이게 한다
  function half(l, s) {
    const dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1], q = 900 / Math.hypot(dx, dy), x = dx * q, y = dy * q, nx = -y * s, ny = x * s;
    ctx.beginPath();
    ctx.moveTo(l.a[0] - x, l.a[1] - y); ctx.lineTo(l.a[0] + x, l.a[1] + y);
    ctx.lineTo(l.a[0] + x + nx, l.a[1] + y + ny); ctx.lineTo(l.a[0] - x + nx, l.a[1] - y + ny);
    ctx.closePath();
    ctx.clip();
  }
  const dot = (x, y, r, color, q = r) => oval(x, y, r, q, color, 0, 1);
  function fill(color) { ctx.fillStyle = color; ctx.fillRect(-200, -200, 400, 400); }
  function ring(f, k, color) { outline(f.poly, f.hole, k); ctx.fillStyle = color; ctx.fill('evenodd'); }
  // 간식마다 늘 같은 자리에 흩뿌린다
  const scatter = (n, seed, fn) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + seed, r = 92 * Math.sqrt((i + 0.5) / n); fn(Math.cos(a) * r, Math.sin(a) * r, i); } };

  // open: 잘라서 속이 보이는 그림
  const ART = {
    melon(f, open) {
      if (!open) {
        fill('#7cc96a');
        for (let i = -2; i <= 2; i++) stroke(Array.from({ length: 9 }, (_, k) => [i * 44 * (1 - Math.abs(k - 4) * 0.12) + (k % 2 ? 7 : -7), -100 + k * 25]), 13, '#3f8f4d');
        dot(-46, -44, 20, 'rgba(255,255,255,.3)', 11);
      } else {
        fill('#5fae58'); ring(f, 0.92, '#f3f7d0'); ring(f, 0.85, '#ff6f69');
        scatter(15, 1, (x, y) => dot(x * 0.8, y * 0.68, 3.6, INK, 5));
      }
    },
    cookie(f, open) {
      fill('#e8b36b'); ring(f, 0.9, open ? '#f5cf8f' : '#efc07c');
      scatter(13, f.seed, (x, y, i) => { oval(x * 0.86, y * 0.86, 11 + i % 3 * 2, 9, '#7a4a35', 0, i); dot(x * 0.86 - 3, y * 0.86 - 3, 2.6, 'rgba(255,255,255,.35)'); });
    },
    egg(f) {
      fill('#fffdf6'); ring(f, 0.9, '#fff');
      const a = f.seed, x = Math.cos(a) * 24, y = Math.sin(a) * 24;
      oval(x, y, 41, 39, '#ffc93c', 3); dot(x - 13, y - 14, 10, 'rgba(255,255,255,.75)', 7);
    },
    pear(f, open) {
      if (open) { fill('#c8cf52'); ring(f, 0.91, '#fff7d6'); oval(2, 44, 24, 32, '#f3e2a4', 0); dot(-8, 42, 4, INK, 7); dot(12, 42, 4, INK, 7); } else {
        fill('#d9dd62'); dot(46, 40, 46, 'rgba(255,160,110,.45)', 54); dot(-30, 20, 12, 'rgba(255,255,255,.4)', 26);
        scatter(14, 2, (x, y) => dot(x * 0.8, y + 12, 2, '#a9a83c'));
      }
      stroke([[0, -124], [3, -98]], 10, '#8d5f3c');
    },
    strawberry(f, open) {
      fill('#ff5d62');
      if (open) { ring(f, 0.88, '#ff9b97'); ring(f, 0.55, '#ffe9e2'); } else scatter(22, 3, (x, y) => dot(x, y, 3.2, '#ffe28a', 5));
      poly([[-110, -120], [110, -120], [84, -62], [52, -80], [30, -50], [4, -76], [-24, -50], [-50, -80], [-86, -58]], '#79c05b', 3, 2);
    },
    fish(f, open) {
      fill('#dd9a4d');
      if (open) { ring(f, 0.88, '#f7d9a0'); ring(f, 0.7, '#7b3f3a'); scatter(12, 1, (x, y) => dot(x * 0.8, y * 0.5, 6, '#96524a', 5)); } else {
        ring(f, 0.9, '#eeb163');
        for (let c = 0; c < 4; c++) for (let r = -2; r <= 2; r++) { ctx.beginPath(); ctx.arc(-38 + c * 25, r * 23 + (c % 2 ? 11 : 0), 12, -1.4, 1.4); ctx.lineWidth = 3.5; ctx.strokeStyle = '#b9743a'; ctx.stroke(); }
        [[-14, 8], [0, 0], [14, -8]].forEach(([y]) => stroke([[84, y], [112, y * 2.4]], 3.5, '#b9743a'));
        stroke([[-62, -52], [-52, 0], [-62, 50]], 3.5, '#b9743a');
        oval(-86, -14, 7, 8, INK, 0); dot(-88, -17, 2.4, '#fff');
      }
    },
    mushroom(f, open) {
      fill(open ? '#fff3df' : '#fbe9cd');
      ctx.fillStyle = open ? '#f1cfae' : '#f0716a'; ctx.beginPath(); ctx.moveTo(-140, 14); ctx.quadraticCurveTo(0, 40, 140, 14); ctx.lineTo(140, -140); ctx.lineTo(-140, -140); ctx.fill();
      if (open) for (let i = -5; i <= 5; i++) stroke([[i * 17, 18], [i * 13, -26]], 3, '#d8a986');
      else [[-62, -34, 17], [-8, -66, 20], [52, -40, 15], [4, -12, 12], [86, -4, 11]].forEach(([x, y, r]) => dot(x, y, r, '#fff8ec', r * 0.85));
      stroke([[-140, 14], [-60, 25], [0, 28], [60, 25], [140, 14]], 3);
    },
    pizza(f) {
      fill('#ffd267');
      ctx.fillStyle = '#d99450'; ctx.beginPath(); ctx.moveTo(-130, -46); ctx.quadraticCurveTo(0, -84, 130, -42); ctx.lineTo(130, -130); ctx.lineTo(-130, -130); ctx.fill();
      stroke([[-130, -46], [-60, -63], [0, -66], [60, -62], [130, -42]], 3);
      [[-38, -32, 18], [36, -26, 20], [-6, 26, 17]].forEach(([x, y, r]) => { oval(x, y, r, r * 0.94, '#e2574c', 2.6, x); dot(x - 5, y - 5, 4, '#f58a78'); });
      [[4, -40], [14, 58], [-34, 12], [62, -48]].forEach(([x, y]) => stroke([[x - 6, y], [x + 5, y + 5]], 6, '#6fae52'));
    },
    carrot(f, open) {
      fill('#ff9c42');
      if (open) { ring(f, 0.88, '#ffb968'); ring(f, 0.5, '#ffd596'); } else [[-66, -16, -46, -14], [-20, -40, 4, -36], [40, 46, 60, 42], [-30, 30, -10, 32], [30, -10, 52, -8]].forEach(([a, b, c, d]) => stroke([[a, b], [c, d]], 4, '#d97526'));
      ctx.fillStyle = '#79c05b'; ctx.fillRect(84, -100, 60, 200); stroke([[84, -100], [88, 0], [84, 100]], 3);
    },
    banana(f, open) {
      fill('#ffdd4a');
      if (open) ring(f, 0.9, '#fff3c4'); else { stroke([[-86, -12], [-40, 34], [20, 44], [74, 14], [104, -34]], 4, '#dcae2c'); }
      dot(-114, -58, 19, '#7d5a3a'); dot(116, -64, 17, '#8f7a3a');
    },
    donut(f, open) {
      fill('#e3a765');
      ring(f, 0.88, open ? '#f8dca8' : '#ff9fb8');
      if (!open) scatter(26, 4, (x, y, i) => stroke([[x - 4, y - 3 + i % 3 * 3], [x + 4, y + 3 - i % 3 * 3]], 5, ['#fff', '#ffe14d', '#8fd3f5', '#b6e388'][i % 4]));
    },
    avocado(f) {
      fill('#5d8a4a'); ring(f, 0.92, '#cfe08a'); ring(f, 0.8, '#eef0b4');
      if (f.pit) { oval(f.pit[0], f.pit[1], 25, 25, '#9a6444', 3.5, 2); dot(f.pit[0] - 8, f.pit[1] - 9, 7, 'rgba(255,255,255,.45)', 5); }
    },
    cake(f) {
      fill('#ffd9e2'); ring(f, 0.86, '#fffaf2');
      ctx.setLineDash([1, 17]); outline(f.poly, null, 0.92); ctx.lineWidth = 11; ctx.lineCap = 'round'; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.setLineDash([]);
    },
  };

  function berry(x, y) {
    dot(x, y + 5, 15, 'rgba(91,58,50,.15)', 12);
    smooth([[x - 14, y - 7], [x, y - 11], [x + 14, y - 7], [x + 11, y + 6], [x, y + 16], [x - 11, y + 6]]);
    paint('#ff5d62', 3);
    [[-5, 0], [5, 0], [0, 7]].forEach(([a, b]) => dot(x + a, y + b, 1.6, '#ffe28a'));
    poly([[x - 9, y - 9], [x, y - 14], [x + 9, y - 9], [x, y - 5]], '#79c05b', 2, 2);
  }

  // at: 그릴 자리 (없으면 간식 자리), size: 배율, tilt: 더 돌리기, planes: 남길 조각
  function food(f, { at = null, about = null, size = 1, tilt = 0, planes = [], open = false, dx = 0, dy = 0, shade = true } = {}) {
    ctx.save();
    if (at) { ctx.translate(at[0], at[1]); ctx.rotate(tilt); ctx.scale(size, size); ctx.translate(-about[0], -about[1]); }
    ctx.translate(f.x + (f.ox || 0) + dx, f.y + (f.oy || 0) + dy);
    ctx.rotate(f.rot);
    ctx.transform(...f.m, 0, 0);
    const line = 4.5 / Math.sqrt(Math.abs(f.m[0] * f.m[3]));
    ctx.save();
    if (shade) { // 도마에 지는 그림자
      ctx.save();
      planes.forEach(h => half(h.l, h.s));
      const [a, , c, d] = f.m, s = Math.sin(f.rot), k = Math.cos(f.rot), X = 7 * s, Y = 7 * k; // 화면 아래로 7
      ctx.translate((d * X - c * Y) / (a * d), Y / d);
      outline(f.poly, f.hole); ctx.fillStyle = 'rgba(91,58,50,.2)'; ctx.fill('evenodd');
      ctx.restore();
    }
    planes.forEach(h => half(h.l, h.s));
    ctx.save();
    outline(f.poly, f.hole); ctx.clip('evenodd');
    ART[f.kind](f, open);
    ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = line * 2; // 잘린 면
    planes.forEach(({ l }) => { const q = 900 / Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]), x = (l.b[0] - l.a[0]) * q, y = (l.b[1] - l.a[1]) * q; ctx.beginPath(); ctx.moveTo(l.a[0] - x, l.a[1] - y); ctx.lineTo(l.a[0] + x, l.a[1] + y); ctx.stroke(); });
    ctx.restore();
    outline(f.poly, f.hole); ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = line; ctx.stroke();
    ctx.restore();
    // 딸기는 반으로 안 쪼개지고 가운데가 있는 쪽을 따라간다
    f.berries.filter(b => planes.every(({ l, s }) => ((l.b[0] - l.a[0]) * (b[1] - l.a[1]) - (l.b[1] - l.a[1]) * (b[0] - l.a[0])) * s > 0)).forEach(b => berry(b[0], b[1]));
    ctx.restore();
  }

  /* ---------- 친구들: 머리 가운데가 (x, y), 반지름은 약 40 ---------- */
  const PALS = {
    bear: { fur: '#c98f5e', inner: '#f3d3ae', rx: 45, ry: 40, ear: 'round', muzzle: '#f3d9ba', size: 1.14 },
    pig: { fur: '#ffb3bd', inner: '#ff8fa3', rx: 45, ry: 39, ear: 'flap', size: 1.12 },
    cat: { fur: '#fbe3bd', inner: '#ffb3bd', rx: 42, ry: 35, ear: 'point', size: 1 },
    rabbit: { fur: '#fffaf4', inner: '#ffc4cf', rx: 38, ry: 35, ear: 'long', size: 1 },
    frog: { fur: '#a5d977', inner: '#fff', rx: 44, ry: 33, ear: 'eye', size: 1 },
    chick: { fur: '#ffdc55', inner: '#ff9a3d', rx: 34, ry: 32, ear: 'tuft', size: 0.8 },
    mouse: { fur: '#c9c5d6', inner: '#ffc4cf', rx: 33, ry: 29, ear: 'big', size: 0.8 },
  };

  // mood: wait | want | joy | wow | cry | sulk | eat, look: 눈길 (-1~1), bite: 볼 움직임
  function friend(x, y, kind, { mood = 'wait', size = 1, look = 0, bite = 0, t = 0, down = 0.5 } = {}) {
    const p = PALS[kind], { rx, ry } = p, chew = mood === 'eat' ? Math.sin(bite) : 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(p.size * size, p.size * size);
    oval(0, ry + 34, rx * 0.86, 42, p.fur, 4, 5); // 몸
    oval(0, ry + 38, rx * 0.5, 32, p.ear === 'long' ? '#ffeef1' : p.muzzle || 'rgba(255,255,255,.55)', 0, 5);
    for (const d of [-1, 1]) {
      ctx.save();
      ctx.scale(d, 1);
      if (p.ear === 'round') { oval(rx * 0.72, -ry * 0.78, 15, 15, p.fur, 4, 2); dot(rx * 0.72, -ry * 0.78, 7.5, p.inner); }
      if (p.ear === 'big') { oval(rx * 0.86, -ry * 0.85, 20, 20, p.fur, 4, 2); dot(rx * 0.86, -ry * 0.85, 12, p.inner); }
      if (p.ear === 'point') { poly([[11, -ry + 5], [31, -ry - 21], [rx - 3, -ry * 0.42]], p.fur, 4, 2); poly([[19, -ry + 3], [29, -ry - 9], [33, -ry * 0.6]], p.inner, 0, 2); }
      if (p.ear === 'flap') poly([[14, -ry + 3], [40, -ry - 13], [rx - 2, -ry * 0.35]], p.inner, 4, 2);
      if (p.ear === 'long') { ctx.translate(15, -ry + 4); ctx.rotate(0.16 + (mood === 'cry' || mood === 'sulk' ? 0.8 : Math.sin(t * 2) * 0.05)); oval(0, -25, 10.5, 32, p.fur, 4, 2); dot(0, -24, 5, p.inner, 21); }
      if (p.ear === 'eye') oval(22, -ry + 3, 16, 16, p.fur, 4, 2);
      ctx.restore();
    }
    if (p.ear === 'tuft') stroke([[-6, -ry - 8], [0, -ry + 2], [1, -ry - 12], [3, -ry + 2], [9, -ry - 7]], 4);
    oval(0, 0, rx * (1 + chew * 0.05), ry * (1 - chew * 0.05), p.fur, 4, 1);
    if (p.ear === 'eye') for (const d of [-1, 1]) dot(d * 22, -ry + 6, 12.5, p.fur);

    const ey = p.ear === 'eye' ? -ry + 3 : -4, ex = p.ear === 'eye' ? 22 : rx * 0.44, L = look * 3.4;
    if (p.muzzle) oval(0, 13, 17, 13, p.muzzle, 0, 3);
    for (const d of [-1, 1]) {
      const q = d * ex;
      if (mood === 'joy' || mood === 'eat') stroke([[q - 6, ey + 2], [q, ey - 4], [q + 6, ey + 2]], 4);
      else if (mood === 'cry') { stroke([[q - 6, ey - 1], [q, ey + 3], [q + 6, ey - 1]], 4); const k = (t * 1.6 + (d > 0 ? 0.4 : 0)) % 1; ctx.globalAlpha = 1 - k; oval(q + d * 4, ey + 10 + k * 22, 4.5, 6.5, '#8fd3f5', 2); ctx.globalAlpha = 1; }
      else if (mood === 'sulk') { stroke([[q - 6, ey + 1], [q + 6, ey + 1]], 4); stroke([[q + d * 7, ey - 11], [q - d * 5, ey - 6]], 3.6); }
      else {
        const r = mood === 'wow' ? 7.5 : 5.2;
        oval(q + L * 0.6, ey + down * 2, r, r * 1.2, INK, 0, 1);
        dot(q + L * 0.6 + 2, ey + down * 2 - 2.6, mood === 'wow' ? 3 : 2); ctx.fillStyle = '#fff'; ctx.fill();
        if (mood === 'wow') dot(q + L * 0.6 - 2.5, ey + down * 2 + 3, 1.8, '#fff');
      }
      dot(d * (ex + 9), ey + (p.ear === 'eye' ? 26 : 12), mood === 'eat' ? 9 : 6.5, 'rgba(255,110,110,.42)', mood === 'eat' ? 7 : 4.5);
    }
    const my = p.ear === 'eye' ? 6 : 11;
    if (kind === 'chick') { poly([[-9, my - 2], [0, my - 8], [9, my - 2], [0, my + (mood === 'joy' || mood === 'wow' ? 11 : 5)]], '#ff9a3d', 3, 4); if (mood === 'joy' || mood === 'wow') stroke([[-8, my - 1], [8, my - 1]], 2.4); }
    else {
      if (kind === 'pig') { oval(0, my - 3, 13, 9.5, p.inner, 3, 3); dot(-4.5, my - 3, 2.4, INK, 3.4); dot(4.5, my - 3, 2.4, INK, 3.4); }
      else if (kind !== 'frog') oval(0, my - 5, 4.6, 3.4, kind === 'bear' ? INK : '#ff8fa3', kind === 'bear' ? 0 : 2);
      const m = my + (kind === 'pig' ? 10 : 2), w = kind === 'frog' ? 1.7 : 1;
      if (mood === 'joy') { ctx.beginPath(); ctx.moveTo(-10 * w, m); ctx.quadraticCurveTo(0, m + 20, 10 * w, m); ctx.closePath(); paint('#e2646f', 3); }
      else if (mood === 'wow' || mood === 'want') oval(0, m + 5, 5 * w, mood === 'wow' ? 7 : 4.5, '#e2646f', 3);
      else if (mood === 'cry') { ctx.beginPath(); ctx.moveTo(-9 * w, m + 11); ctx.quadraticCurveTo(0, m - 5, 9 * w, m + 11); ctx.closePath(); paint('#e2646f', 3); }
      else if (mood === 'sulk') stroke([[-8 * w, m + 7], [-3 * w, m + 3], [3 * w, m + 7], [8 * w, m + 3]], 3.4);
      else if (mood === 'eat') oval(chew * 2, m + 4, 6 * w, 2 + Math.abs(chew) * 3, '#e2646f', 3);
      else stroke([[-8 * w, m], [-4 * w, m + 5], [0, m], [4 * w, m + 5], [8 * w, m]], 3.4);
    }
    ctx.restore();
  }

  function plate(x, y, r, label) {
    oval(x, y + 3, r, r * 0.34, '#dfeaf2', 4, 3);
    oval(x, y, r * 0.72, r * 0.2, '#fff', 0, 3);
    if (label) { roundBox(x - 23, y + 16, 46, 32, 9, '#fff7d6', 3.5); text(label, x, y + 33, 23, '#ffd23c'); }
  }

  // 칼끝이 (x, y), 칼날이 a 방향으로 누워 있다
  function knife(x, y, a, size = 1) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(a); ctx.scale(size, size);
    if (Math.cos(a) < 0) ctx.scale(1, -1);
    ctx.beginPath(); ctx.moveTo(0, 2); ctx.quadraticCurveTo(10, -17, 32, -17); ctx.lineTo(74, -17); ctx.lineTo(74, 3); ctx.lineTo(6, 4); ctx.closePath(); paint('#eef5f9', 3.5);
    stroke([[22, -9], [62, -9]], 3, '#c4d6e0');
    roundBox(73, -19, 42, 17, 7, '#ff8fa3', 3.5);
    dot(84, -10, 2.4, '#fff'); dot(103, -10, 2.4, '#fff');
    ctx.restore();
  }

  function cloth(x, y, k, t) { // k: 덮인 정도
    ctx.save();
    ctx.translate(x, y - (1 - k) * 420);
    ctx.scale(1 + (1 - k) * 0.25, 1);
    const pts = [];
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * TAU, c = Math.cos(a), s = Math.sin(a), q = 158 / Math.pow(Math.pow(Math.abs(c), 5) + Math.pow(Math.abs(s), 5), 0.2);
      pts.push([c * (q + (i % 2 ? 6 : -3)), s * (q * 0.95 + (i % 2 ? 6 : -3)) + Math.sin(t * 2 + i) * 0.8]);
    }
    smooth(pts); paint('#fffaf0', 0);
    ctx.save(); smooth(pts); ctx.clip();
    ctx.fillStyle = 'rgba(255,120,130,.5)';
    for (let i = -4; i < 4; i++) { ctx.fillRect(i * 48, -190, 24, 380); ctx.fillRect(-190, i * 48, 380, 24); }
    ctx.restore();
    smooth(pts); paint(null, 4);
    text('?', 0, 4, 92, '#fff27a');
    ctx.restore();
  }

  function tray(kind, x, y, rot, t) {
    if (kind === 'spin') {
      oval(x, y + 6, 172, 166, '#c9b3dd', 4, 2); oval(x, y, 168, 162, '#e9ddf5', 4, 2);
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; dot(Math.cos(a) * 146, Math.sin(a) * 141, 8, i % 2 ? '#ffc4cf' : '#fff'); }
      ctx.restore();
    } else {
      for (const y0 of [-112, 112]) stroke([[62, y + y0], [418, y + y0]], 8, '#c08a56');
    }
  }

  /* ---------- 배경: 움직이지 않으므로 한 번만 그려 두고 쓴다 ---------- */
  const cache = new Map();
  function background(W, H, v) {
    const key = [W, H, dpr].join();
    let cv = cache.get(key);
    if (!cv) {
      cache.clear();
      cv = document.createElement('canvas');
      cv.width = Math.ceil(W * dpr); cv.height = Math.ceil(H * dpr);
      const prev = ctx;
      ctx = cv.getContext('2d');
      ctx.scale(dpr, dpr);
      ctx.translate(v.x, v.y);
      ctx.scale(v.s, v.s);
      kitchen(-v.x / v.s, (W - v.x) / v.s, -v.y / v.s, (H - v.y) / v.s);
      ctx = prev;
      cache.set(key, cv);
    }
    ctx.drawImage(cv, 0, 0, cv.width / dpr, cv.height / dpr);
  }

  // 게임 좌표(480 × 640)로 그린다. l, r, t, b: 화면에 보이는 끝
  function kitchen(l, r, t, b) {
    ctx.fillStyle = '#d8f0e2'; ctx.fillRect(l, t, r - l, 260 - t);
    ctx.fillStyle = '#c8e7d6';
    for (let x = Math.floor(l / 48) * 48; x < r; x += 48) ctx.fillRect(x, t, 24, 260 - t);
    // 창밖 하늘
    roundBox(150, 34, 180, 122, 12, '#bfe6fa', 4);
    dot(285, 66, 15, '#fff0a0'); dot(196, 98, 22, '#fff', 10); dot(214, 90, 16, '#fff', 12);
    ctx.save(); ctx.beginPath(); ctx.rect(153, 37, 174, 116); ctx.clip(); dot(180, 172, 74, '#b5dd94', 44); dot(300, 176, 80, '#9fd07f', 40); ctx.restore();
    stroke([[240, 36], [240, 154]], 4);
    for (const [x0, d] of [[132, 1], [348, -1]]) { poly([[x0, 22], [x0 + d * 58, 22], [x0 + d * 40, 90], [x0 + d * 8, 134]], '#ffd1dc', 4, x0); }
    roundBox(116, 14, 248, 14, 6, '#d9a566', 4);
    // 넓은 화면에서 보이는 선반
    for (const x of [-230, 530]) {
      roundBox(x, 150, 190, 13, 5, '#d9a566', 4);
      [[24, '#ff9fb0'], [74, '#ffd86b'], [124, '#a5d6f2']].forEach(([d, c], i) => { roundBox(x + d, 108 - i % 2 * 12, 34, 42 + i % 2 * 12, 8, c, 3.5); roundBox(x + d + 3, 100 - i % 2 * 12, 28, 10, 4, '#fffdf8', 3.5); });
    }
    // 조리대
    ctx.fillStyle = '#f7dcae'; ctx.fillRect(l, 214, r - l, b - 214);
    ctx.fillStyle = '#eec88f'; ctx.fillRect(l, 262, r - l, 9);
    stroke([[l, 214], [r, 214]], 4);
    ctx.fillStyle = '#ffeccc'; ctx.fillRect(l, 271, r - l, b - 271);
    for (let y = 318, i = 0; y < b; y += 62, i++) for (let x = Math.floor(l / 240) * 240 + (i % 2) * 120; x < r; x += 240) stroke([[x, y], [x + 92, y + 3]], 3, '#f3d6a4');
    // 도마
    roundBox(46, 288, 388, 286, 30, '#c98d55', 4.5);
    roundBox(46, 280, 388, 284, 30, '#e8b87c', 4.5);
    [[84, 318, 190, 314], [250, 330, 392, 324], [80, 528, 220, 536], [280, 520, 398, 526], [76, 424, 110, 422], [372, 430, 404, 432]].forEach(([a, c, d, e]) => stroke([[a, c], [d, e]], 3, '#d5a066'));
    oval(404, 306, 9, 9, '#c98d55', 3);
  }

  window.Draw = {
    begin(c, time, scale) { ctx = c; boil = Math.floor(time * 6) % 3; dpr = scale || dpr; },
    clear() { cache.clear(); },
    background, food, friend, plate, knife, cloth, tray, berry, star, oval, stroke, poly, text, heart, roundBox,
  };
})();
