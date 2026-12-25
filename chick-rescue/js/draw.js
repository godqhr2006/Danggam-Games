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

  // 공중에 뜬 별: 웃는 얼굴로 둥실거린다
  function bonus(x, y, t, left) {
    if (left < 2 && Math.floor(t * 8) % 2) return; // 사라지기 전에 깜빡
    y += Math.sin(t * 3) * 4;
    oval(x, y, 30, 30, 'rgba(255,242,150,.5)', 0);
    star(x, y, 23 + Math.sin(t * 6) * 1.5, '#ffe14d', 3, Math.sin(t * 2) * 0.15);
    for (const d of [-1, 1]) oval(x + d * 5, y, 2, 3, INK, 0);
    stroke([[x - 3, y + 6], [x, y + 8], [x + 3, y + 6]], 2);
  }

  /* ---------- 병아리: 가운데가 (0, 0), 보통 병아리 반지름 18 ---------- */
  const COATS = {
    normal: { body: '#ffd84d', wing: '#ffc02e', rx: 19, ry: 18 },
    heavy: { body: '#ffb35c', wing: '#f0913a', rx: 28, ry: 24 },
    fluff: { body: '#fff8ea', wing: '#ffdfe6', rx: 19, ry: 18 },
  };

  function face(mood, y, wide) {
    for (const d of [-1, 1]) {
      const x = d * wide;
      if (mood === 'joy') stroke([[x - 3.5, y + 1.5], [x, y - 2.5], [x + 3.5, y + 1.5]], 2.6);
      else if (mood === 'squish') stroke([[x + d * 3, y - 3.5], [x - d * 3, y], [x + d * 3, y + 3.5]], 2.6);
      else if (mood === 'sulk') { stroke([[x - 3.5, y], [x + 3.5, y]], 2.6); stroke([[x + d * 5, y - 7], [x - d * 3, y - 4]], 2.2); }
      else if (mood === 'fall') { oval(x, y, 5.2, 5.8, '#fff', 2, d); oval(x, y + 1, 2.2, 2.5, INK, 0); }
      else { oval(x, y, 3, 3.8, INK, 0); oval(x + 1, y - 1.5, 1.1, 1.2, '#fff', 0); }
      oval(d * (wide + 5), y + 6, 3.5, 2.3, 'rgba(255,95,95,.45)', 0);
    }
    if (mood === 'fall' || mood === 'joy') { // 활짝 벌린 부리
      poly([[-5, y + 5], [0, y + 2], [5, y + 5], [0, y + 12]], '#e2646f', 2, 4);
      poly([[-5, y + 5], [0, y + 1], [5, y + 5]], '#ff9a3d', 2, 5);
    } else poly([[-4.5, y + 5], [0, y + 2], [4.5, y + 5], [0, y + 8.5]], '#ff9a3d', 2, 4);
    if (mood === 'sulk') oval(wide + 6, y + 3, 2.4, 3.6, '#9adcff', 1.5);
  }

  // flap: 날개짓(-1~1), run: 달리는 발 (없으면 대롱대롱)
  function chick(x, y, { kind = 'normal', mood = 'idle', sx = 1, sy = 1, rot = 0, flap = 0, run = null, helmet = false, size = 1 } = {}) {
    const c = COATS[kind], { rx, ry } = c;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(sx * size, sy * size);
    for (const d of [-1, 1]) { // 발
      const k = run === null ? 0 : Math.sin(run + (d > 0 ? Math.PI : 0)), fx = d * 6 + k * 5, fy = ry + 6 - Math.max(0, k) * 4;
      stroke([[d * 6, ry - 3], [fx, fy]], 2.6, '#e8802f');
      stroke([[fx - 3.5, fy + 1.5], [fx, fy], [fx + 3.5, fy + 1.5]], 2.6, '#e8802f');
    }
    if (kind === 'fluff') {
      ctx.beginPath(); // 몽글몽글한 솜털
      for (let i = 0; i <= 11; i++) {
        const a = i / 11 * TAU, m = a - TAU / 22, r = 20 + jit(i % 11, 6, 0.6);
        if (i) ctx.quadraticCurveTo(Math.cos(m) * 30, Math.sin(m) * 29, Math.cos(a) * r, Math.sin(a) * r);
        else ctx.moveTo(r, 0);
      }
      ctx.closePath();
      paint(c.body, 3);
    } else {
      if (!helmet) stroke([[-4, -ry - 5], [0, -ry + 1], [1, -ry - 7], [2, -ry + 1], [6, -ry - 4]], 2.6);
      oval(0, 0, rx, ry, c.body, 3, 2);
    }
    if (kind === 'heavy') oval(0, 11, 17, 10, '#ffd9a0', 0);
    for (const d of [-1, 1]) { // 날개
      ctx.save();
      ctx.translate(d * (rx - 1), 2);
      ctx.rotate(d * (0.5 - flap * 0.9));
      oval(d * 5, 0, 8, 5, c.wing, 2.6, d + 3);
      ctx.restore();
    }
    face(mood, -3, kind === 'heavy' ? 9 : 7);
    if (helmet) {
      ctx.beginPath();
      ctx.arc(0, -8, 15, Math.PI, 0);
      ctx.closePath();
      paint('#ee5d4a', 2.8);
      roundBox(-19, -11, 38, 6, 3, '#ee5d4a', 2.6);
      star(0, -15, 5, '#ffe14d', 1.6);
    }
    ctx.restore();
  }

  function bomb(x, y, t, size = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    stroke([[7, -16], [12, -25], [19, -24]], 4.5);
    stroke([[7, -16], [12, -25], [19, -24]], 2, '#e8cfa4');
    star(20, -24, 8 + Math.sin(t * 30) * 2.5, '#ff8a3d', 2, t * 6);
    oval(0, 0, 19, 19, '#665a7a', 3, 3);
    roundBox(0, -21, 12, 7, 2, '#8a7da0', 2.6);
    oval(-8, -9, 4, 3, 'rgba(255,255,255,.5)', 0);
    for (const d of [-1, 1]) {
      oval(d * 6.5, 0, 4, 4.5, '#fff', 0); oval(d * 5.5, 1, 1.9, 2.3, INK, 0);
      stroke([[d * 11, -8], [d * 3, -4]], 2.6);
    }
    stroke([[-5, 10], [-2, 7.5], [1, 10], [5, 7.5]], 2.4, '#fff');
    ctx.restore();
  }

  // 이불과 양쪽을 든 소방대원. dip: 눌린 깊이, dipAt: 눌린 곳, run: 달리는 발
  function blanket(x, y, half, { dip = 0, dipAt = 0, perfect = 0.3, run = 0, mood = 'idle', t = 0 } = {}) {
    for (const d of [-1, 1]) chick(x + d * (half + 11), y + 8 + Math.abs(Math.sin(run)) * -2, { helmet: true, mood, run, size: 0.72, flap: 0.7, rot: d * Math.max(0, dip) * -0.008 });
    const sag = 7 + dip * 1.7, w = half + 3, sway = Math.sin(t * 5) * 1.5, m = x + dipAt * 0.8;
    const cloth = () => {
      ctx.beginPath();
      ctx.moveTo(x - w, y - 4);
      ctx.quadraticCurveTo(m, y + sag * 1.3, x + w, y - 4);
      ctx.lineTo(x + w - 2, y + 9);
      for (let i = 5; i >= 0; i--) { // 나풀거리는 아랫단
        const k = i / 6, px = x - w + 2 + (w * 2 - 4) * k, bend = Math.sin((k + 1 / 12) * Math.PI) * sag * 0.75;
        ctx.quadraticCurveTo(px + w / 6, y + 17 + bend + sway * (i % 2 ? 1 : -1), px, y + 9 + Math.sin(k * Math.PI) * sag * 0.75);
      }
      ctx.closePath();
    };
    cloth(); paint('#fffdf8', 0);
    ctx.save();
    cloth(); ctx.clip();
    ctx.fillStyle = '#bfe0f5';
    for (let i = -4; i <= 4; i++) if (i % 2) ctx.fillRect(x + i * half * 0.3 - half * 0.09, y - 20, half * 0.18, 90);
    ctx.fillStyle = '#ff8fa3'; // 한가운데
    ctx.fillRect(x - half * perfect, y - 20, half * perfect * 2, 90);
    ctx.restore();
    cloth(); paint(null, 3.2);
  }

  function shadow(x, y, left, bad) {
    ctx.globalAlpha = Math.max(0.2, 0.75 - left / 2.4);
    oval(x, y, 11 + left * 15, 4 + left * 3, bad ? '#d8402f' : INK, 0);
    ctx.globalAlpha = 1;
  }

  function flame(x, y, s, t) {
    const w = Math.sin(t * 9 + x) * 3;
    const tongue = (k, color, line) => {
      smooth([[x - 13 * s * k, y - 4 * s * k], [x - 10 * s * k, y - 20 * s * k], [x + w * k, y - 44 * s * k], [x + 11 * s * k, y - 19 * s * k], [x + 13 * s * k, y - 4 * s * k], [x, y + 5 * s * k]]);
      paint(color, line);
    };
    tongue(1, '#ff8a4d', 3); tongue(0.58, '#ffe066', 0);
  }

  function nest(x, y, count, hop) {
    // 구한 병아리들이 고개를 내민다
    [[0, 0], [-19, 3], [19, 3]].slice(0, Math.min(3, count)).forEach(([dx, dy], i) =>
      chick(x + dx, y - 6 + dy - Math.abs(Math.sin(hop * 9 + i)) * Math.min(1, hop) * 14, { mood: 'joy', size: 0.68, flap: hop > 0 ? Math.sin(hop * 30) : 0 }));
    ctx.beginPath();
    ctx.moveTo(x - 41, y + 2);
    ctx.quadraticCurveTo(x, y + 12, x + 41, y + 2);
    ctx.quadraticCurveTo(x + 34, y + 36, x, y + 37);
    ctx.quadraticCurveTo(x - 34, y + 36, x - 41, y + 2);
    ctx.closePath();
    paint('#d9a566', 3.5);
    [[-32, 12, -8, 18], [-22, 24, 6, 27], [2, 15, 31, 11], [8, 29, 25, 21], [-44, 3, -30, 8], [32, 7, 46, -1]].forEach(([a, b, c, d]) => stroke([[x + a, y + b], [x + c, y + d]], 2.4, '#9c6b3b'));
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
      ctx.fillStyle = '#cfeaf8';
      ctx.fillRect(0, 0, W, H);
      ctx.translate(v.x, v.y);
      ctx.scale(v.s, v.s);
      town(-v.x / v.s, (W - v.x) / v.s, -v.y / v.s, (H - v.y) / v.s);
      ctx = prev;
      cache.set(key, cv);
    }
    ctx.drawImage(cv, 0, 0, cv.width / dpr, cv.height / dpr);
  }

  // 게임 좌표(480 × 640)로 그린다. l, r, t, b: 화면에 보이는 끝
  function town(l, r, t, b) {
    const G = 606;
    oval(390, 70, 46, 46, 'rgba(255,248,190,.6)', 0); oval(390, 70, 30, 30, '#fff0a0', 3.5);
    for (let x = Math.floor(l / 260) * 260; x < r; x += 260) {
      for (const [dx, y, k] of [[150, 118, 1], [20, 238, 0.7], [90, t + 60, 0.8]]) {
        oval(x + dx, y, 34 * k, 14 * k, '#fff', 0); oval(x + dx - 16 * k, y - 8 * k, 17 * k, 14 * k, '#fff', 0); oval(x + dx + 10 * k, y - 11 * k, 20 * k, 17 * k, '#fff', 0);
      }
    }
    // 먼 언덕과 집들
    for (let x = Math.floor(l / 300) * 300 - 100; x < r + 200; x += 300) { oval(x, G + 20, 210, 130, '#d8edc0', 0); oval(x + 150, G + 30, 190, 100, '#c3e3a6', 0); }
    for (let x = Math.floor(l / 190) * 190 + 20, i = 0; x < r; x += 190, i++) {
      roundBox(x, G - 74, 46, 76, 3, ['#ffe3d3', '#fff3cf', '#e6e0f7'][i % 3], 2.4);
      poly([[x - 6, G - 74], [x + 23, G - 104], [x + 52, G - 74]], ['#f2a79a', '#a9cdea', '#f5c56f'][i % 3], 2.4, i);
      roundBox(x + 14, G - 56, 17, 17, 2, '#cfeaf8', 2);
    }
    // 땅
    ctx.fillStyle = '#a9d67f'; ctx.fillRect(l, G, r - l, b - G);
    ctx.fillStyle = '#efd9ae'; ctx.fillRect(l, G + 24, r - l, Math.min(70, b - G));
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (let x = Math.floor(l / 80) * 80; x < r; x += 80) ctx.fillRect(x, G + 55, 40, 6);
    stroke([[l, G], [r, G]], 3.5);
    for (let x = Math.floor(l / 64) * 64 + 24, i = 0; x < r; x += 64, i++) {
      stroke([[x - 5, G + 9], [x - 2, G + 15], [x, G + 7], [x + 2, G + 15], [x + 5, G + 9]], 2, '#6faa50');
      if (b > G + 130) oval(x + 20, G + 125 + (i % 3) * 38, 5, 5, i % 2 ? '#fff' : '#ffd1dc', 2, i);
    }

    // 소방차 (넓은 화면에서만 보인다)
    const fx = 560;
    roundBox(fx, G - 78, 150, 62, 8, '#ee5d4a', 4);
    poly([[fx + 150, G - 64], [fx + 188, G - 64], [fx + 206, G - 38], [fx + 206, G - 16], [fx + 150, G - 16]], '#ee5d4a', 4, 3);
    poly([[fx + 158, G - 56], [fx + 184, G - 56], [fx + 196, G - 38], [fx + 158, G - 38]], '#cfeaf8', 3, 4);
    roundBox(fx + 160, G - 76, 16, 11, 4, '#7db8ff', 3);
    ctx.fillStyle = '#fffdf8'; ctx.fillRect(fx + 3, G - 44, 144, 9);
    stroke([[fx - 14, G - 92], [fx + 136, G - 92]], 4); stroke([[fx - 14, G - 82], [fx + 136, G - 82]], 4);
    for (let i = 0; i < 8; i++) stroke([[fx - 4 + i * 18, G - 92], [fx - 4 + i * 18, G - 82]], 3);
    for (const d of [36, 170]) { oval(fx + d, G - 12, 18, 18, '#6b5a66', 4, d); oval(fx + d, G - 12, 7, 7, '#fffdf8', 2.5, d); }

    // 불난 집
    roundBox(-130, 74, 172, G - 74, 4, '#ffe0c2', 4);
    ctx.fillStyle = 'rgba(214,140,96,.35)';
    for (let i = 0; i < 26; i++) ctx.fillRect(-118 + (i * 61) % 142, 98 + i * 19, 15, 7);
    poly([[-146, 78], [-118, 28], [30, 28], [58, 78]], '#e8705a', 4, 5);
    for (let i = 0; i < 3; i++) for (const x of [-104, -34]) {
      roundBox(x, 236 + i * 110, 44, 52, 4, '#cfeaf8', 3.5);
      stroke([[x + 22, 236 + i * 110], [x + 22, 288 + i * 110]], 3); stroke([[x, 262 + i * 110], [x + 44, 262 + i * 110]], 3);
    }
    roundBox(-14, 100, 48, 66, 6, '#ffb35c', 3.5); // 병아리가 나오는 창문
    roundBox(-24, 170, 96, 12, 4, '#fffdf8', 3.5);
    poly([[30, 182], [58, 182], [40, 204]], '#d9a566', 3, 2);

    // 둥지 나무
    poly([[426, G + 2], [430, 520], [442, 520], [448, G + 2]], '#b98055', 3.5, 6);
    stroke([[436, 548], [462, 524]], 6, '#b98055');
    for (const [x, y, q] of [[492, 512, 26], [398, 540, 14], [470, 516, 20]]) oval(x, y, q, q * 0.8, '#8cc76a', 3, x);
  }

  window.Draw = {
    begin(c, time, scale) { ctx = c; boil = Math.floor(time * 6) % 3; dpr = scale || dpr; },
    clear() { cache.clear(); },
    background, chick, bomb, blanket, shadow, flame, nest, bonus, star, oval, stroke, poly, text, heart, roundBox,
  };
})();
