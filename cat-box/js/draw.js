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

  /* ---------- 냥이: 한 칸이 100, 가운데가 (0, 0) ---------- */
  const COATS = [
    { body: '#ffb04f', inner: '#ffd9a0', spot: '#e58127' },               // 치즈
    { body: '#6a5f78', inner: '#ff9fb2', spot: '#fffaf6', eye: '#ffe45c' }, // 턱시도
    { body: '#8cc4ee', inner: '#d7ecfb', spot: '#5f9ccc' },               // 접힌 귀
    { body: '#fffaf6', inner: '#ffc4d1', spot: '#ff5d7d' },               // 리본
    { body: '#ff9dbb', inner: '#ffd3df', spot: '#e0688f' },               // 큰 귀
    { body: '#8fd98a', inner: '#c9f2b8', spot: '#4fa65a' },               // 개구리 모자
    { body: '#ffe066', inner: '#ffe066', spot: '#a8663a' },               // 사자 갈기
  ];

  // 식빵처럼 네모난 몸
  function loaf(fill, w = 47, h = 40, y = 6) {
    const pts = [];
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * TAU, c = Math.cos(a), s = Math.sin(a), p = 0.55;
      pts.push([Math.sign(c) * Math.pow(Math.abs(c), p) * w + jit(i, 2, 0.9), y + Math.sign(s) * Math.pow(Math.abs(s), p) * h + jit(i, 6, 0.9)]);
    }
    smooth(pts);
    paint(fill, 4.5);
  }

  function ears(kind, c) {
    if (kind === 6) { // 귀 대신 삐죽삐죽한 갈기
      const pts = [];
      for (let i = 0; i < 26; i++) {
        const a = i / 26 * TAU, r = i % 2 ? 42 : 54;
        pts.push([Math.cos(a) * r, 2 + Math.sin(a) * r * 0.94]);
      }
      poly(pts, c.spot, 4.5, 4);
      return;
    }
    for (const d of [-1, 1]) {
      if (kind === 2) continue; // 접힌 귀는 몸 위에 그린다
      if (kind === 5) { oval(d * 25, -34, 14, 14, c.body, 4.5, d + 4); continue; }
      const big = kind === 4 ? 1 : 0, tall = kind === 1 ? 7 : 0;
      poly([[d * (44 + big * 4), -10], [d * (38 + big * 9), -43 - tall], [d * 10, -28]], c.body, 4.5, d + 2);
      poly([[d * (37 + big * 4), -20], [d * (35 + big * 8), -35 - tall], [d * 21, -27]], c.inner, 0, d);
    }
  }

  function marks(kind, c) {
    if (kind === 0) {
      [-13, 0, 13].forEach(x => stroke([[x, -31], [x * 0.85, x ? -20 : -15]], 6, c.spot));
      for (const d of [-1, 1]) { stroke([[d * 44, 14], [d * 34, 15]], 5, c.spot); stroke([[d * 43, 27], [d * 33, 26]], 5, c.spot); }
    } else if (kind === 1) {
      oval(0, 25, 24, 17, c.spot, 0, 3);
      poly([[-6, -31], [6, -31], [0, -12]], c.spot, 0);
    } else if (kind === 2) {
      for (const d of [-1, 1]) smooth2([[d * 42, -22], [d * 14, -33], [d * 20, -14], [d * 32, -9]], c.spot);
    } else if (kind === 3) {
      for (const d of [-1, 1]) poly([[26, -29], [26 + d * 17, -40], [26 + d * 17, -19]], c.spot, 3.5, d);
      oval(26, -29, 6, 6, '#ff8fa8', 3.5);
    } else if (kind === 4) {
      stroke([[-10, -26], [0, -22], [10, -26]], 3.5, c.spot);
      stroke([[-8, -18], [0, -14], [8, -18]], 3.5, c.spot);
    } else if (kind === 5) {
      for (const d of [-1, 1]) { oval(d * 25, -35, 8, 8, '#fff', 0); oval(d * 25, -34, 4.5, 4.5, INK, 0); }
      oval(0, 11, 37, 27, '#fff3dc', 3.5, 8); // 모자 밖으로 나온 얼굴
    }
  }
  function smooth2(pts, fill) { smooth(pts); paint(fill, 4); }

  function face(kind, c, mood) {
    const ink = c.eye || INK, y = 4;
    for (const d of [-1, 1]) {
      const x = d * 20;
      if (mood === 'joy') stroke([[x - 8, y + 3], [x, y - 6], [x + 8, y + 3]], 5, ink);
      else if (mood === 'squish') stroke([[x - 7 * -d, y - 7], [x + 6 * -d, y], [x - 7 * -d, y + 7]], 5, ink);
      else if (mood === 'sleep') stroke([[x - 8, y], [x, y + 5], [x + 8, y]], 5, ink);
      else if (mood === 'blink') stroke([[x - 7, y + 1], [x + 7, y + 1]], 5, ink);
      else if (mood === 'wow' || mood === 'scared') {
        oval(x, y, 10, 11, '#fff', 3.5, d);
        oval(x, y + (mood === 'scared' ? 2 : 0), 4, 4.5, INK, 0);
      } else {
        oval(x, y, 7.5, 9, ink, 0);
        if (c.eye) oval(x, y, 2.8, 7, INK, 0); else oval(x + 2.5, y - 3.5, 2.8, 3, '#fff', 0);
      }
      oval(d * 33, y + 13, 7, 4.5, 'rgba(255,95,125,.45)', 0);
    }
    const my = y + 13;
    if (mood === 'joy') { smooth([[-9, my], [9, my], [5, my + 13], [-5, my + 13]]); paint('#e2646f', 3.5); }
    else if (mood === 'wow' || mood === 'scared') oval(0, my + 4, 5.5, 6.5, '#e2646f', 3.5);
    else stroke([[-9, my + 1], [-4, my + 6], [0, my + 1], [4, my + 6], [9, my + 1]], 3.8);
    oval(0, my - 4, 4, 2.8, '#ff7f97', 0);
    if (mood === 'scared') smooth2([[38, -20], [44, -8], [38, -3], [32, -8]], '#9adcff');
  }

  function cat(kind, mood) {
    const c = COATS[kind];
    if (mood === 'sleep') oval(0, 39, 58, 17, '#c7a7ee', 4, 3); // 방석에 딱 붙어 잔다
    ears(kind, c);
    if (kind === 6) loaf(c.body, 38, 32, 6); else loaf(c.body);
    marks(kind, c);
    face(kind, c, mood);
    for (const d of [-1, 1]) if (mood !== 'sleep') oval(d * 14, 42, 9, 5.5, kind === 1 ? '#fffaf6' : c.body, 3.5, d + 9);
    if (mood === 'sleep') { // 수면 모자
      poly([[-24, -30], [-12, -56], [16, -58], [36, -44], [14, -46], [24, -30]], '#7d8fe0', 4);
      oval(0, -29, 28, 7, '#fffaf6', 4, 5);
      oval(37, -41, 7.5, 7.5, '#fffaf6', 3.5);
    }
  }

  // 택배 상자: 안에 든 냥이의 귀와 꼬리가 삐져나온다
  function parcel(kind) {
    const c = COATS[kind];
    ctx.beginPath();
    ctx.moveTo(30, 6); ctx.quadraticCurveTo(54, -12, 40, -38);
    ctx.lineCap = 'round';
    ctx.lineWidth = 17; ctx.strokeStyle = INK; ctx.stroke();
    ctx.lineWidth = 9; ctx.strokeStyle = c.body; ctx.stroke();
    poly([[-43, -26], [38, -26], [43, 44], [-43, 44]], '#d9a066', 4.5, 3);
    poly([[-46, -30], [42, -30], [42, -10], [-46, -10]], '#eab97d', 4.5, 5);
    poly([[-10, -30], [8, -30], [8, 8], [-10, 8]], '#fff0c4', 3, 6);
    oval(-1, 25, 32, 14, '#4a302b', 3.5, 4); // 구멍 속 눈
    for (const d of [-1, 1]) { oval(d * 13 - 1, 25, 8.5, 9, '#fff', 0); oval(d * 13 + 1, 26, 4, 5, INK, 0); }
  }

  function churu() {
    ctx.save();
    ctx.rotate(0.5);
    oval(0, 0, 46, 46, 'rgba(255,242,122,.65)', 0);
    poly([[-15, -34], [15, -34], [15, 44], [-15, 44]], '#ff7fa0', 4.5, 2);
    poly([[-15, -34], [15, -34], [8, -46], [-8, -46]], '#fff0c4', 4, 3);
    stroke([[-9, 36], [9, 36]], 3);
    oval(0, 4, 11, 8, '#fff', 0);
    poly([[8, 4], [19, -4], [19, 12]], '#fff', 0);
    oval(-5, 2, 1.8, 1.8, INK, 0);
    ctx.restore();
  }

  // 같은 그림을 매번 다시 그리지 않도록 저장해 둔다
  const cache = new Map();
  function sprite(type, kind, mood, size) {
    const key = [type, kind, mood, boil, Math.round(size), dpr].join();
    let cv = cache.get(key);
    if (cv) return cv;
    cv = document.createElement('canvas');
    cv.width = cv.height = Math.ceil(size * 1.4 * dpr);
    const prev = ctx;
    ctx = cv.getContext('2d');
    ctx.translate(cv.width / 2, cv.height / 2);
    ctx.scale(size * dpr / 100, size * dpr / 100);
    if (type === 'box') parcel(kind);
    else if (type === 'churu') churu();
    else cat(kind, type === 'sleepy' ? 'sleep' : mood);
    ctx = prev;
    cache.set(key, cv);
    return cv;
  }

  // sx, sy: 찌그러짐. 닿은 벽 쪽을 붙인 채로 눌린다
  function piece(p, x, y, size, { mood = 'idle', sx = 1, sy = 1, ax = 0, ay = 0, rot = 0 } = {}) {
    const cv = sprite(p.type, p.kind, p.type === 'cat' ? mood : '-', size), w = size * 1.4;
    ctx.save();
    ctx.translate(x + ax * size * 0.5, y + ay * size * 0.5);
    ctx.scale(sx, sy);
    ctx.translate(-ax * size * 0.5, -ay * size * 0.5);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(cv, -w / 2, -w / 2, w, w);
    ctx.restore();
  }

  function heart(x, y, r, color, line = 2.5) {
    ctx.beginPath();
    ctx.moveTo(x, y + r);
    ctx.bezierCurveTo(x - r * 1.9, y - r * 0.2, x - r * 0.9, y - r * 1.4, x, y - r * 0.4);
    ctx.bezierCurveTo(x + r * 0.9, y - r * 1.4, x + r * 1.9, y - r * 0.2, x, y + r);
    ctx.closePath();
    paint(color, line);
  }

  /* ---------- 배경: 햇살 드는 방 ---------- */
  // 움직이지 않으므로 한 번만 그려 두고 쓴다
  function background(W, H, floor, danger) {
    const key = ['room', W, H, floor, danger, dpr].join();
    let cv = cache.get(key);
    if (!cv) {
      cv = document.createElement('canvas');
      cv.width = Math.ceil(W * dpr); cv.height = Math.ceil(H * dpr);
      const prev = ctx;
      ctx = cv.getContext('2d');
      ctx.scale(dpr, dpr);
      room(W, H, floor, danger);
      ctx = prev;
      cache.set(key, cv);
    }
    ctx.drawImage(cv, 0, 0, cv.width / dpr, cv.height / dpr);
  }

  function room(W, H, floor, danger) {
    ctx.fillStyle = danger ? '#ffd9d2' : '#fff0dc';
    ctx.fillRect(0, 0, W, floor);
    ctx.fillStyle = danger ? 'rgba(255,140,140,.22)' : 'rgba(255,196,170,.28)';
    for (let x = 18; x < W; x += 72) ctx.fillRect(x, 0, 30, floor);

    // 창문
    const wx = W * 0.14, wy = floor * 0.3;
    roundBox(wx - 62, wy - 58, 124, 116, 14, '#bfe6ff', 5);
    oval(wx + 24, wy - 22, 15, 15, '#fff27a', 0);
    oval(wx - 20, wy + 16, 26, 11, '#fff', 0);
    stroke([[wx, wy - 58], [wx, wy + 58]], 5); stroke([[wx - 62, wy], [wx + 62, wy]], 5);
    roundBox(wx - 72, wy + 56, 144, 13, 6, '#fffdf8', 4);

    // 바닥
    ctx.fillStyle = '#f0c896';
    ctx.fillRect(0, floor, W, H - floor);
    for (let i = 1; i < 5; i++) stroke([[0, floor + (H - floor) * i / 5], [W, floor + (H - floor) * i / 5]], 2, 'rgba(150,90,50,.25)');
    stroke([[0, floor], [W, floor]], 4);

    // 캣타워
    const tx = W * 0.88, top = floor * 0.3;
    roundBox(tx - 10, top, 20, floor - top + 14, 4, '#e8cfa4', 4);
    for (let y = top + 16; y < floor; y += 13) stroke([[tx - 9, y], [tx + 9, y + 4]], 2.5, '#b98d5c');
    roundBox(tx - 56, top - 8, 112, 18, 9, '#ff9fb2', 4);
    roundBox(tx - 74, floor * 0.68, 104, 18, 9, '#a7d8f0', 4);
    roundBox(tx - 66, floor + 8, 132, 18, 9, '#c9b2f0', 4);
    // 털실
    const yx = W * 0.1, yy = floor + (H - floor) * 0.45;
    oval(yx, yy, 24, 24, '#ff8fa3', 4, 4);
    stroke([[yx - 17, yy - 8], [yx + 14, yy - 14]], 2.5); stroke([[yx - 20, yy + 4], [yx + 19, yy - 2]], 2.5); stroke([[yx - 12, yy + 16], [yx + 17, yy + 9]], 2.5);
  }

  // 위에서 내려다본 골판지 상자. 가운데가 (0, 0), 안쪽 한 변이 b
  function carton(b, n, danger, f) {
    const h = b / 2, e = 11, o = h + e;
    poly([[-o + 4, o], [-o + f, o + f + 12], [o - f, o + f + 12], [o - 4, o]], 'rgba(110,65,40,.22)', 0);
    [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([cx, sy], i) => { // 날개
      const at = (a, d) => [a * -sy + d * cx, a * cx + d * sy];
      poly([at(-o + 4, o), at(-o + f, o + f), at(o - f, o + f), at(o - 4, o)], i % 2 ? '#e9b77c' : '#dfa869', 4.5, i + 2);
    });
    roundBox(-o, -o, o * 2, o * 2, 10, '#c98f55', 4.5);
    roundBox(-h - 2, -h - 2, b + 4, b + 4, 7, danger ? '#ffd0bd' : '#f8dfb5', 3.5);
    ctx.fillStyle = 'rgba(190,125,70,.13)';
    const s = b / n;
    for (let i = 0; i < n * n; i++) if ((i % n + Math.floor(i / n)) % 2) ctx.fillRect(-h + (i % n) * s, -h + Math.floor(i / n) * s, s, s);
  }

  // 앞발: 처음에 기울이는 방법을 보여 준다
  function paw(x, y, r) {
    oval(x, y + r * 1.5, r * 0.8, r * 1.5, '#fffaf6', 4, 6);
    oval(x, y, r, r * 0.92, '#fffaf6', 4, 7);
    oval(x, y + r * 0.2, r * 0.42, r * 0.34, '#ff9fb2', 0);
    [-0.5, 0, 0.5].forEach(d => oval(x + d * r, y - r * (d ? 0.36 : 0.52), r * 0.17, r * 0.2, '#ff9fb2', 0));
  }

  window.Draw = {
    begin(c, time, scale) { ctx = c; boil = Math.floor(time * 6) % 3; dpr = scale || dpr; },
    clear() { cache.clear(); },
    background, carton, piece, paw, oval, stroke, poly, text, heart, roundBox, COATS,
  };
})();
