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

  const COLOR = ['#ff8a80', '#79c8f2', '#ffd95a'];

  /* ---------- 유령 우체국 ---------- */
  const NIGHT = [['#cbbcf0', '#bfaee9', '#a893dd'], ['#b7c9f2', '#a9bdec', '#8fa6df'], ['#e3bde2', '#d8aed8', '#c493c6'], ['#b5dcd8', '#a5d0cb', '#83b8b2']];
  const theme = lv => NIGHT[Math.floor((lv - 1) / 3) % NIGHT.length];
  function room(l, t, r, b, lv, time) {
    const S = theme(lv);
    ctx.fillStyle = S[0]; ctx.fillRect(l, t, r - l, b - t);
    ctx.fillStyle = S[1]; for (let y = Math.floor(t / 46), i; y * 46 < b; y++) for (i = Math.floor(l / 92); i * 92 < r; i++) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(i * 92 + (y % 2 ? 46 : 0) + 4, y * 46 + 4, 84, 38, 9) : ctx.rect(i * 92 + (y % 2 ? 46 : 0) + 4, y * 46 + 4, 84, 38); ctx.fill(); }
    for (const x of [76, 404]) { // 초승달 창
      oval(x, 128, 38, 38, '#54497e', 4, x); oval(x + 6, 124, 17, 17, '#fff2a8', 0, 2); dot(x + 14, 119, 14, '#54497e');
      [[-18, -10], [-10, 14], [18, 16]].forEach(([a, q], i) => dot(x + a, 128 + q, 2 + Math.sin(time * 3 + i + x) * 0.8, '#fff'));
    }
    ctx.fillStyle = S[2]; ctx.fillRect(l, 560, r - l, b - 560); stroke([[l, 560], [r, 560]], 4);
    ctx.globalAlpha = 0.35; for (let x = Math.floor(l / 80) * 80; x < r; x += 80) stroke([[x + 40, 560], [x + 40 + (x - 200) * 0.25, b]], 3, S[0]); ctx.globalAlpha = 1;
  }

  // 벨트. roll: 흐른 정도, chute: 돌려보내는 구멍이 열렸는지
  function belt(top, end, roll, chute) {
    roundBox(168, top - 26, 144, end - top + 62, 16, '#8a7f9c', 4);
    ctx.save(); ctx.beginPath(); ctx.rect(178, top - 18, 124, end - top + 46); ctx.clip();
    ctx.fillStyle = '#6d6283'; ctx.fillRect(178, top - 18, 124, end - top + 46);
    for (let y = top - 60 + (roll % 40); y < end + 60; y += 40) stroke([[190, y], [240, y + 13], [290, y]], 5, '#8478a0');
    ctx.restore();
    roundBox(178, top - 18, 124, end - top + 46, 10, null, 4);
    for (let y = end + 4; y < end + 30; y += 9) stroke([[184, y], [296, y]], 3.4, y % 2 ? '#ff8a80' : '#fff2a8'); // 끝은 위험!
    roundBox(158, top - 62, 164, 46, 12, '#fff6e2', 4); // 나오는 곳
    ctx.fillStyle = '#4a4164'; ctx.fillRect(182, top - 28, 116, 14); stroke([[182, top - 28], [298, top - 28]], 4);
    star(240, top - 42, 9, '#ffd95a', 3);
    if (chute) {
      roundBox(170, end + 56, 140, 52, 18, '#fff6e2', 4); roundBox(182, end + 64, 116, 24, 10, '#4a4164', 3);
      stroke([[218, end + 98], [258, end + 98]], 0.1); poly([[222, end + 70], [258, end + 70], [240, end + 84]], '#8fe0a0', 3, 2);
    }
  }

  function mark(k, x, y, s, color = '#fff') {
    if (k === 0) star(x, y, 15 * s, color, 3.2);
    else if (k === 1) heart(x, y, 11.5 * s, color, 3.2);
    else { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.beginPath(); ctx.arc(0, 0, 13, 0.9, 5.4); ctx.quadraticCurveTo(-5, 0, 8, 10.2); ctx.closePath(); paint(color, 3.2); ctx.restore(); }
  }
  // k: 0 네모, 1 동그라미, 2 세모
  function shape(k, x, y, s, fill, line = 4) {
    if (k === 0) roundBox(x - 29 * s, y - 27 * s, 58 * s, 54 * s, 7 * s, fill, line);
    else if (k === 1) oval(x, y, 31 * s, 30 * s, fill, line, 2);
    else { ctx.beginPath(); ctx.moveTo(x, y - 34 * s); ctx.quadraticCurveTo(x + 6 * s, y - 34 * s, x + 35 * s, y + 21 * s); ctx.quadraticCurveTo(x + 36 * s, y + 27 * s, x + 29 * s, y + 27 * s); ctx.lineTo(x - 29 * s, y + 27 * s); ctx.quadraticCurveTo(x - 36 * s, y + 27 * s, x - 35 * s, y + 21 * s); ctx.quadraticCurveTo(x - 6 * s, y - 34 * s, x, y - 34 * s); ctx.closePath(); paint(fill, line); }
  }
  function parcel(x, y, p, { size = 1, rot = 0, veil = false, glow = 0 } = {}) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale(size, size);
    if (glow) { ctx.globalAlpha = 0.5 * glow; dot(0, 0, 46, '#fff'); ctx.globalAlpha = 1; }
    dot(0, 29, 30, 'rgba(60,45,80,.25)', 7);
    if (veil) { smooth([[-34, 26], [-34, -8], [-20, -30], [0, -35], [20, -30], [34, -8], [34, 26], [18, 20], [0, 28], [-18, 20]]); paint('#fffaf4', 4); text('?', 0, -2, 28, '#d9c9f5'); ctx.restore(); return; }
    shape(p.shape, 0, 0, 1, COLOR[p.color], 4);
    if (p.shape === 0) stroke([[-29, -14], [29, -14]], 3, 'rgba(255,255,255,.6)'); else dot(p.shape === 1 ? -13 : -8, p.shape === 1 ? -17 : -10, 5, 'rgba(255,255,255,.6)', 3.5);
    mark(p.mark, 0, p.shape === 2 ? 9 : 5, 0.98);
    ctx.restore();
  }

  // 문의 규칙 그림. 문마다 한 가지만 본다
  function rule(x, y, r, size = 1, hot = 0) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(size, size);
    if (hot) { ctx.globalAlpha = hot * 0.7; roundBox(-50, -48, 100, 96, 24, '#fff27a', 0); ctx.globalAlpha = 1; }
    roundBox(-41, -39, 82, 78, 16, '#fffdf8', 4);
    if (r.key === 'color') { smooth([[-26, -4], [-16, -24], [6, -22], [25, -14], [22, 8], [26, 22], [4, 24], [-18, 25], [-28, 12]]); paint(COLOR[r.v], 4); dot(-9, -10, 5, 'rgba(255,255,255,.65)', 3.5); }
    if (r.key === 'shape') { ctx.setLineDash([7, 6]); shape(r.v, 0, 1, 0.86, '#efe8f8', 4); ctx.setLineDash([]); }
    if (r.key === 'mark') mark(r.v, 0, 1, 1.75, '#fff');
    if (r.not) { ctx.beginPath(); ctx.arc(0, 0, 31, 0, TAU); ctx.lineWidth = 12; ctx.strokeStyle = INK; ctx.stroke(); stroke([[-21, -21], [21, 21]], 12); ctx.beginPath(); ctx.arc(0, 0, 31, 0, TAU); ctx.lineWidth = 6; ctx.strokeStyle = '#ff5d62'; ctx.stroke(); stroke([[-21, -21], [21, 21]], 6, '#ff5d62'); }
    ctx.restore();
  }

  // mood: idle | joy | wow | cry
  function ghost(x, y, { size = 1, mood = 'idle', t = 0, look = 0, tint = '#fff', arms = 0, rot = 0 } = {}) {
    ctx.save();
    ctx.translate(x, y + Math.sin(t * 3) * 3); ctx.rotate(rot); ctx.scale(size, size);
    const w = i => Math.sin(t * 6 + i * 1.7) * 3;
    if (arms) for (const d of [-1, 1]) oval(d * 33, 2 - arms * 12, 10, 8, tint, 4, d + 2);
    ctx.beginPath(); ctx.moveTo(-30, 26 + w(0)); ctx.bezierCurveTo(-34, -20, -24, -38, 0, -38); ctx.bezierCurveTo(24, -38, 34, -20, 30, 26 + w(4));
    ctx.quadraticCurveTo(22, 38 + w(3), 15, 26 + w(3)); ctx.quadraticCurveTo(7, 40 + w(2), 0, 27 + w(2)); ctx.quadraticCurveTo(-8, 40 + w(1), -15, 26 + w(1)); ctx.quadraticCurveTo(-23, 38 + w(0), -30, 26 + w(0));
    ctx.closePath(); paint(tint, 4);
    for (const d of [-1, 1]) {
      const q = d * 11 + look * 4;
      if (mood === 'joy') stroke([[q - 5, -8], [q, -14], [q + 5, -8]], 4); else if (mood === 'cry') { stroke([[q - 5, -12], [q, -8], [q + 5, -12]], 4); oval(q + d * 3, 0 + (t * 20 % 10), 3.4, 5, '#8fd3f5', 2); } else oval(q, -11, mood === 'wow' ? 6 : 4.6, mood === 'wow' ? 8 : 6.4, INK, 0, 1);
      dot(d * 19 + look * 3, 0, 5.4, 'rgba(255,120,150,.5)', 3.8);
    }
    const m = look * 4;
    if (mood === 'joy') { ctx.beginPath(); ctx.moveTo(m - 8, 0); ctx.quadraticCurveTo(m, 15, m + 8, 0); ctx.closePath(); paint('#e2646f', 3); } else if (mood === 'wow') oval(m, 5, 5, 7, '#e2646f', 3); else if (mood === 'cry') stroke([[m - 6, 8], [m, 3], [m + 6, 8]], 3.4); else stroke([[m - 5, 1], [m, 5], [m + 5, 1]], 3.4);
    ctx.restore();
  }

  // 문 하나. open: 열린 정도(0~1)
  function door(x, y, { open = 0, mood = 'idle', t = 0, look = 0, bad = 0 } = {}) {
    dot(x, y + 88, 62, 'rgba(60,45,80,.22)', 9);
    ctx.beginPath(); ctx.moveTo(x - 56, y + 86); ctx.lineTo(x - 56, y - 20); ctx.quadraticCurveTo(x - 54, y - 72, x, y - 74); ctx.quadraticCurveTo(x + 54, y - 72, x + 56, y - 20); ctx.lineTo(x + 56, y + 86); ctx.closePath(); paint(bad ? '#ff9f9a' : '#fff6e2', 4);
    ctx.save();
    ctx.beginPath(); ctx.moveTo(x - 43, y + 86); ctx.lineTo(x - 43, y - 16); ctx.quadraticCurveTo(x - 42, y - 59, x, y - 61); ctx.quadraticCurveTo(x + 42, y - 59, x + 43, y - 16); ctx.lineTo(x + 43, y + 86); ctx.closePath(); paint('#4a4164', 4); ctx.clip();
    ghost(x, y + 26 - open * 8, { size: 1.04 + open * 0.12, mood, t, look, arms: open });
    ctx.restore();
  }

  window.Draw = {
    COLOR,
    begin(c, t, ratio = 1) { ctx = c; boil = Math.floor(t * 7); dpr = ratio; },
    paint, oval, poly, stroke, text, roundBox, heart, star, dot, room, belt, parcel, rule, ghost, door, mark, shape,
  };
})();
