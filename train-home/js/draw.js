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
  // roof: 집 지붕과 기차 색
  const PALS = {
    frog: { fur: '#a5d977', inner: '#fff', rx: 44, ry: 33, ear: 'eye', size: 0.98, roof: '#6cbf4b' },
    pig: { fur: '#ffb3bd', inner: '#ff8fa3', rx: 43, ry: 38, ear: 'flap', size: 1, roof: '#ff8fc0' },
    chick: { fur: '#ffdc55', inner: '#ff9a3d', rx: 40, ry: 37, ear: 'tuft', size: 1, roof: '#ffd02e' },
    penguin: { fur: '#5d74ad', inner: '#fff', rx: 41, ry: 38, ear: 'none', size: 1, roof: '#4f86e0' },
    bear: { fur: '#c08453', inner: '#f3d3ae', rx: 43, ry: 38, ear: 'round', muzzle: '#f3d9ba', size: 1, roof: '#9a6238' },
    mouse: { fur: '#c9c5d6', inner: '#ffc4cf', rx: 38, ry: 33, ear: 'big', size: 1, roof: '#a98be6' },
    cat: { fur: '#ffc27a', inner: '#ffb3bd', rx: 43, ry: 36, ear: 'point', size: 1, roof: '#ff8a3c' },
    rabbit: { fur: '#fffaf4', inner: '#ffc4cf', rx: 38, ry: 35, ear: 'long', size: 0.96, roof: '#f0574f' },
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

  /* ---------- 들판과 철길 ---------- */
  // lv에 따라 낮 → 노을 → 밤으로 바뀐다
  const SKY = [['#bfe59a', '#b2dc8c', '#93c86f'], ['#cfe58f', '#c3db80', '#9dc665'], ['#f1d99a', '#e8cd88', '#bfb565'], ['#a9cdb4', '#9cc2a8', '#78a98c']];
  const theme = lv => SKY[Math.floor((lv - 1) / 3) % SKY.length];
  function field(l, t, r, b, lv) {
    const S = theme(lv);
    ctx.fillStyle = S[0]; ctx.fillRect(l, t, r - l, b - t);
    for (let y = Math.floor(t / 72) * 72 + 50, j = 0; y < b; y += 72, j++) for (let x = Math.floor(l / 72) * 72 + 24; x < r; x += 72) {
      if ((Math.round((x - 24) / 72) + Math.round((y - 50) / 72)) & 1) { ctx.fillStyle = S[1]; ctx.beginPath(); ctx.ellipse(x + 36, y + 36, 40, 37, 0, 0, TAU); ctx.fill(); }
    }
  }
  // 빈칸 꾸미기
  function deco(x, y, k, lv, t) {
    const S = theme(lv);
    if (k < 0.3) { // 나무
      const q = 0.85 + k, sway = Math.sin(t * 1.4 + x) * 1.2;
      dot(x, y + 22, 20, 'rgba(91,58,50,.13)', 7);
      roundBox(x - 4, y + 4, 8, 18, 3, '#b98357', 3);
      oval(x + sway, y - 7, 19 * q, 20 * q, S[2], 3.4, x);
      dot(x - 6 + sway, y - 14, 5, 'rgba(255,255,255,.35)', 4);
    } else if (k < 0.5) { // 꽃
      [[-13, 6], [9, -8], [15, 13]].forEach(([a, b], i) => { for (let j = 0; j < 5; j++) dot(x + a + Math.cos(j * 1.257) * 4.4, y + b + Math.sin(j * 1.257) * 4.4, 3.2, ['#fff', '#ffc4d6', '#fff2a8'][(i + Math.floor(k * 40)) % 3]); dot(x + a, y + b, 2.8, '#ffb52e'); });
    } else if (k < 0.6) { // 바위
      oval(x + 4, y + 6, 15, 11, '#dcd8d2', 3.2, x); oval(x - 11, y + 11, 9, 7, '#ece8e2', 3.2, y);
    } else if (k < 0.635) { // 물웅덩이와 오리
      oval(x, y + 3, 28, 19, '#a4dcf2', 3.2, x);
      oval(x + Math.sin(t * 0.7 + y) * 7, y - 1, 8, 6, '#fff', 2.6, 2); dot(x + Math.sin(t * 0.7 + y) * 7 + 6, y - 7, 4.8, '#fff'); dot(x + Math.sin(t * 0.7 + y) * 7 + 11, y - 6, 2.6, '#ff9a3d', 1.8);
    } else [[-14, 8], [8, -10], [16, 15]].forEach(([a, b]) => stroke([[x + a - 4, y + b - 6], [x + a, y + b], [x + a + 4, y + b - 6]], 2.6, S[2])); // 풀
  }

  // list: [{ pts, off }] 점을 잇는 철길. off는 지금 막힌 쪽
  function rails(list) {
    list.forEach(r => stroke(r.pts, 33));
    list.forEach(r => stroke(r.pts, 27, '#f0dcb4'));
    list.forEach(r => {
      ctx.globalAlpha = r.off ? 0.35 : 1;
      const at = k => { // k: 0~1 자리와 방향
        const q = k * (r.pts.length - 1), i = Math.min(r.pts.length - 2, Math.floor(q)), a = r.pts[i], b = r.pts[i + 1], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [a[0] + (b[0] - a[0]) * (q - i), a[1] + (b[1] - a[1]) * (q - i), -(b[1] - a[1]) / n, (b[0] - a[0]) / n];
      };
      const n = r.ties || 4;
      ctx.lineCap = 'butt';
      for (let i = 0; i < n; i++) { const [x, y, u, v] = at((i + 0.5) / n); ctx.beginPath(); ctx.moveTo(x - u * 11, y - v * 11); ctx.lineTo(x + u * 11, y + v * 11); ctx.lineWidth = 5; ctx.strokeStyle = '#c08e5c'; ctx.stroke(); }
      for (const d of [-6.5, 6.5]) stroke(r.pts.map((_, i) => { const [x, y, u, v] = at(i / (r.pts.length - 1)); return [x + u * d, y + v * d]; }), 2.6, '#7d6a68');
      ctx.globalAlpha = 1;
    });
  }

  // 돌아가는 갈림길. path: 켜진 길의 점들, a: 나가는 방향, stop: 막힌 쪽 방향
  function turn(x, y, path, stop, { size = 1, hot = 0, no = 0 } = {}) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(size, size);
    if (hot) oval(0, 0, 38 + hot * 4, 38 + hot * 4, 'rgba(255,242,122,.75)', 0, 3);
    oval(0, 3, 29, 29, INK, 0, 2);
    oval(0, 0, 29, 29, '#fffdf4', 4, 2);
    ctx.save();
    ctx.translate(Math.cos(stop) * 24, Math.sin(stop) * 24); ctx.rotate(stop);
    roundBox(-4, -9, 8, 18, 3, '#ff7a70', 2.6); // 막힌 쪽 차단기
    ctx.restore();
    const P = path.map(([a, b]) => [(a - x) * 0.6, (b - y) * 0.6]), e = P[P.length - 1], q = P[P.length - 2], A = Math.atan2(e[1] - q[1], e[0] - q[0]);
    const head = [[13, 0], [-3, -11], [-3, 11]].map(([u, v]) => [e[0] + u * Math.cos(A) - v * Math.sin(A), e[1] + u * Math.sin(A) + v * Math.cos(A)]);
    stroke(P, 14); poly(head, '#ffb52e', 4, 2); stroke(P, 7.5, '#ffb52e');
    ctx.restore();
    if (no) { oval(x + 25, y - 25, 11.5, 11.5, '#fff', 3, 5); ctx.font = '900 15px "Jua","Malgun Gothic",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK; ctx.fillText(no, x + 25, y - 24); }
  }

  function tunnel(x, y, t, puff = 0) { // (x, y): 철길이 시작되는 곳
    oval(x, y - 6, 66, 44 + puff * 3, '#93c86f', 4, 3);
    dot(x - 34, y - 28, 9, 'rgba(255,255,255,.3)', 6);
    ctx.beginPath(); ctx.moveTo(x - 30, y + 12); ctx.lineTo(x - 30, y - 12); ctx.quadraticCurveTo(x, y - 48, x + 30, y - 12); ctx.lineTo(x + 30, y + 12); ctx.closePath(); paint('#d9cfc6', 4);
    ctx.beginPath(); ctx.moveTo(x - 20, y + 12); ctx.lineTo(x - 20, y - 8); ctx.quadraticCurveTo(x, y - 34, x + 20, y - 8); ctx.lineTo(x + 20, y + 12); ctx.closePath(); paint('#4a3a44', 3);
  }

  // 집 한가운데가 (x, y)
  function house(x, y, kind, { mood = 'idle', hop = 0, size = 1, t = 0, wag = 0 } = {}) {
    const p = PALS[kind];
    ctx.save();
    dot(x, y + 27, 31, 'rgba(91,58,50,.18)', 9);
    ctx.translate(x, y + 28 - hop); ctx.rotate(wag); ctx.scale(size, size); ctx.translate(0, -28);
    roundBox(13, -35, 10, 18, 2, '#e9c6a2', 3.2);
    roundBox(-27, -8, 54, 36, 6, '#fff6e2', 4);
    poly([[-35, -5], [-20, -30], [20, -30], [35, -5]], p.roof, 4, 2);
    stroke([[-24, -14], [24, -14]], 3, 'rgba(255,255,255,.55)');
    face(0, 8, kind, { mood, size: 0.5, t });
    ctx.restore();
  }

  // 손님이 탄 기차칸. a: 가는 방향
  function car(x, y, a, kind, { type = 'plain', open = true, mood = 'idle', t = 0, size = 1, nap = 0 } = {}) {
    const p = PALS[kind], gold = type === 'gold', bob = nap ? 0 : Math.abs(Math.sin(t * 9 + x * 0.05)) * 1.6;
    ctx.save();
    ctx.translate(x, y); ctx.scale(size, size);
    ctx.save();
    ctx.rotate(a);
    if (type === 'express') for (let i = 0; i < 3; i++) stroke([[-30 - (t * 60 + i * 9) % 14, -12 + i * 12], [-46 - (t * 60 + i * 9) % 14, -12 + i * 12]], 4, '#fff');
    dot(-2, 5, 28, 'rgba(91,58,50,.18)', 19);
    for (const s of [-1, 1]) for (const q of [-13, 12]) roundBox(q - 6, s * 17 - 4, 12, 8, 3, '#6a5a63', 2.6);
    roundBox(-25, -17, 50, 34, 11, gold ? '#ffd23c' : !open ? '#d9ab74' : p.roof, 4);
    roundBox(19, -8, 9, 16, 4, gold ? '#fff2a8' : '#fffdf4', 3);
    if (type === 'express') { roundBox(-25, -5, 44, 10, 2, '#fff', 0); }
    ctx.restore();
    ctx.translate(0, -7 - bob);
    if (!open) { roundBox(-18, -17, 36, 32, 4, '#e2b57e', 3.6); stroke([[-18, -7], [18, -7]], 3); stroke([[0, -17], [0, -7]], 6, '#fff1cf'); text('?', 0, 6, 19, '#fff'); } else {
      face(0, 0, kind, { mood: nap ? 'sleep' : mood, size: 0.5, t, look: Math.cos(a) });
      if (gold) poly([[-12, -19], [-14, -32], [-6, -26], [0, -35], [6, -26], [14, -32], [12, -19]], '#ffd23c', 3, 2);
      if (type === 'express') { poly([[-17, -15], [0, -20], [17, -15], [15, -9], [-15, -9]], '#ff5d62', 3, 2); }
    }
    if (nap) for (let i = 0; i < 2; i++) { const k = (t * 0.7 + i * 0.5) % 1; ctx.globalAlpha = 1 - k; text('z', 17 + k * 12, -16 - k * 24, 13 + k * 8, '#fff'); ctx.globalAlpha = 1; }
    ctx.restore();
  }

  function hand(x, y, size = 1) { // 누르라는 손가락. 손끝이 (x, y)
    ctx.save();
    ctx.translate(x, y); ctx.scale(size, size); ctx.rotate(-0.35);
    ctx.beginPath(); ctx.moveTo(-7, 34); ctx.lineTo(-7, 6); ctx.quadraticCurveTo(0, -6, 7, 6); ctx.lineTo(7, 26); ctx.quadraticCurveTo(26, 24, 26, 38); ctx.lineTo(24, 56); ctx.lineTo(-10, 56); ctx.quadraticCurveTo(-22, 44, -17, 34); ctx.closePath();
    paint('#fff', 4);
    ctx.restore();
  }

  window.Draw = {
    PALS,
    begin(c, t, ratio = 1) { ctx = c; boil = Math.floor(t * 7); dpr = ratio; },
    paint, oval, poly, stroke, text, roundBox, heart, star, dot, face, field, deco, rails, turn, tunnel, house, car, hand,
  };
})();
