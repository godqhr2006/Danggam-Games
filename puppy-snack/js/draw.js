// 손그림 느낌의 캔버스 렌더링. 좌표는 400 × 640 세계 기준
(function () {
  'use strict';

  const INK = '#5b3a32';
  const TAU = Math.PI * 2;
  const TABLE = 545;
  let ctx, time = 0, boil = 0;

  // 선이 살짝 떨리는 낙서 느낌
  const jit = (i, seed, amp) => Math.sin(i * 12.9898 + seed * 78.233 + boil * 37.7) * amp;

  function begin(c, t) { ctx = c; time = t; boil = Math.floor(t * 7) % 3; }

  function paint(fill, line = 4) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) { ctx.strokeStyle = INK; ctx.lineWidth = line; ctx.lineJoin = 'round'; ctx.stroke(); }
  }

  function smooth(pts) {
    const n = pts.length;
    const mid = i => [(pts[i][0] + pts[(i + 1) % n][0]) / 2, (pts[i][1] + pts[(i + 1) % n][1]) / 2];
    ctx.beginPath();
    ctx.moveTo(...mid(n - 1));
    for (let i = 0; i < n; i++) ctx.quadraticCurveTo(pts[i][0], pts[i][1], ...mid(i));
    ctx.closePath();
  }

  function blob(pts, fill, line = 4, seed = 1) {
    smooth(pts.map(([x, y], i) => [x + jit(i, seed, 1), y + jit(i, seed + 5, 1)]));
    paint(fill, line);
  }

  function oval(x, y, rx, ry, fill, line = 4, seed = 1, tilt = 0) {
    const pts = [], c = Math.cos(tilt), s = Math.sin(tilt);
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * TAU, w = jit(i, seed, Math.min(1.6, rx * 0.05));
      const px = Math.cos(a) * (rx + w), py = Math.sin(a) * (ry + w);
      pts.push([x + px * c - py * s, y + px * s + py * c]);
    }
    smooth(pts);
    paint(fill, line);
  }

  function box(x, y, w, h, r, fill, line = 4) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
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

  // 휘어진 선: 입, 감은 눈
  function curve(x, y, w, h, line = 4) {
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.quadraticCurveTo(x, y + h, x + w, y);
    ctx.lineCap = 'round';
    paint(null, line);
  }

  function text(str, x, y, size, color) {
    ctx.font = `900 ${size}px "Jua","Malgun Gothic","Apple SD Gothic Neo",sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.22;
    ctx.strokeStyle = INK;
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  /* ---------- 부엌 ---------- */
  function room(left, right, top, bottom) {
    ctx.fillStyle = '#ffeec9';
    ctx.fillRect(left, top, right - left, bottom - top);
    ctx.fillStyle = '#ffe4b3';
    for (let x = Math.floor(left / 56) * 56; x < right; x += 56) ctx.fillRect(x, top, 28, 380 - top);
    // 창문
    box(22, 92, 88, 96, 12, '#bfe6f7', 4);
    const c = 66 + Math.sin(time * 0.25) * 16;
    oval(c, 130, 17, 9, '#fff', 0); oval(c + 11, 124, 11, 9, '#fff', 0);
    stroke([[66, 92], [66, 188]], 4); stroke([[22, 142], [110, 142]], 4);
    // 선반과 단지
    box(292, 156, 92, 10, 4, '#d9a066', 3);
    box(302, 124, 26, 32, 7, '#ffb7c5', 3); box(300, 117, 30, 9, 4, '#fff', 3);
    box(340, 130, 32, 26, 8, '#b5e0c0', 3); oval(356, 126, 8, 5, '#fff', 3);
    // 주인이 일하는 조리대
    ctx.fillStyle = '#f3c9a0'; ctx.fillRect(left, 372, right - left, bottom - 372);
    ctx.fillStyle = '#fffaf0'; ctx.fillRect(left, 262, right - left, 110);
    for (let x = Math.floor(left / 100) * 100; x < right; x += 100) box(x + 6, 284, 88, 76, 8, '#fff3dc', 3);
    box(left - 10, 254, right - left + 20, 18, 5, '#e6b27e', 4);
    stroke([[left, 372], [right, 372]], 4);
  }

  /* ---------- 주인 ---------- */
  // o: { turned 0~1, mad, hop, work }
  function owner(o) {
    const k = o.turned, x = 200, y = 158 - o.hop;
    // 다리와 치마
    for (const s of [-1, 1]) { stroke([[x + s * 18, 340], [x + s * 18, 374]], 17); stroke([[x + s * 18, 340], [x + s * 18, 374]], 10, '#ffe0c7'); }
    // 팔: 일할 때는 앞에서 바쁘고, 화나면 허리에 얹는다
    const w = o.work ? Math.sin(time * 9) * 5 : 0;
    for (const s of [-1, 1]) {
      const arm = o.mad ? [[x + s * 40, y + 78], [x + s * 82, y + 104], [x + s * 46, y + 128]]
        : [[x + s * 40, y + 78], [x + s * 66, y + 104 + s * w], [x + s * 48, y + 116 + s * w]];
      stroke(arm, 24); stroke(arm, 16, '#a9d4ee');
    }
    blob([[x - 38, y + 58], [x, y + 50], [x + 38, y + 58], [x + 48, y + 120], [x + 62, y + 196], [x, y + 206], [x - 62, y + 196], [x - 48, y + 120]], '#a9d4ee', 4, 3);
    if (k < 0.7) { // 앞치마 끈
      stroke([[x - 47, y + 122], [x + 47, y + 122]], 9, '#fff');
      oval(x - 13, y + 124, 13, 8, '#fff', 3, 4, 0.4); oval(x + 13, y + 124, 13, 8, '#fff', 3, 5, -0.4);
    } else blob([[x - 28, y + 84], [x + 28, y + 84], [x + 42, y + 180], [x - 42, y + 180]], '#fff', 3, 6);

    // 머리: 뒤통수에서 얼굴이 돌아 나온다. 돌아온 정도가 곧 남은 시간이다
    oval(x, y - 58, 21, 19, '#8a5a44', 4, 2);
    oval(x, y, 62, 58, '#8a5a44', 4, 3);
    if (k <= 0.01) {
      // 묶어 올린 머릿결
      for (const d of [-30, 0, 30]) stroke([[x + d, y + 22 - Math.abs(d) * 0.3], [x + d * 0.75, y - 6], [x + d * 0.4, y - 34]], 3, '#74483a');
    } else {
      ctx.save();
      ctx.beginPath(); ctx.ellipse(x, y, 60, 56, 0, 0, TAU); ctx.clip();
      const fx = x + (1 - k) * 108;
      oval(fx, y + 13, 51, 46, '#ffe0c7', 3, 4);
      for (const s of [-1, 1]) {
        oval(fx + s * 33, y + 25, 9, 6, '#ffb3ae', 0);
        oval(fx + s * 19, y + 10, 5, o.mad ? 5 : 8, INK, 0);
        if (o.mad) stroke([[fx + s * 31, y - 9], [fx + s * 11, y]], 5);
        else stroke([[fx + s * 26, y - 7], [fx + s * 13, y - 8]], 3);
      }
      if (o.mad) oval(fx, y + 35, 10, 7, '#d9656b', 3); else curve(fx, y + 32, 8, 4, 4);
      ctx.restore();
      oval(x, y, 62, 58, null, 4, 3);
    }
    if (o.mad) { // 부글부글
      const p = 1 + Math.sin(time * 18) * 0.12;
      for (const a of [0, 1, 2, 3]) {
        const c = Math.cos(a * TAU / 4 + 0.8), s = Math.sin(a * TAU / 4 + 0.8);
        stroke([[x + 58 + c * 5, y - 44 + s * 5], [x + 58 + c * 14 * p, y - 44 + s * 14 * p]], 5, '#e2504a');
      }
    }
  }

  /* ---------- 강아지 ---------- */
  // o: { mood: idle | eat | smug | innocent | scared | wary, puff 0~1, squash, chew }
  function dog(o) {
    const eat = o.mood === 'eat', c = eat ? Math.sin(o.chew) : 0, lift = eat ? 12 : 0;
    ctx.save();
    ctx.translate(200, 470 + lift);
    // 꼬리는 기분이 좋을수록 빨리 흔들린다
    const wag = Math.sin(time * (eat || o.mood === 'smug' ? 22 : 6)) * (o.mood === 'scared' ? 0 : 13);
    const tail = [[70, 45], [100, 22], [108 + wag, -8]];
    stroke(tail, 24); stroke(tail, 16, '#f4cf9b');
    ctx.scale(1 + o.squash * 0.16 + c * 0.02, 1 - o.squash * 0.16 - c * 0.03);
    oval(0, 55, 64, 52, '#f4cf9b', 4, 6);
    const flap = o.mood === 'scared' ? 0.5 : eat ? c * 0.12 : 0;
    oval(-70, -32, 19, 41, '#c98f5e', 4, 2, 0.18 + flap); oval(70, -32, 19, 41, '#c98f5e', 4, 3, -0.18 - flap);
    oval(0, -30, 70, 60, '#f4cf9b', 4, 4);
    oval(-25, -44, 21, 21, '#dba671', 0);
    // 욕심낼수록 볼이 빵빵해진다
    for (const s of [-1, 1]) oval(s * (32 + o.puff * 19), -7, 21 + o.puff * 22 + c * 1.5, 17 + o.puff * 19 - c, '#fdebcf', eat ? 3 : 0, 5 + s);
    for (const s of [-1, 1]) oval(s * 46, -14, 8, 5, '#ffb3ae', 0);

    const ex = 24, ey = -42;
    if (o.mood === 'scared') {
      for (const s of [-1, 1]) { oval(s * ex, ey, 13, 15, '#fff', 3); oval(s * ex + Math.sin(time * 50), ey, 3, 3, INK, 0); }
      oval(62, -72, 6, 10, '#9fdcf5', 3);
    } else if (o.mood === 'smug') for (const s of [-1, 1]) curve(s * ex, ey + 2, 10, -13, 4);
    else if (o.mood === 'innocent') { // 딴청: 눈은 저 멀리
      for (const s of [-1, 1]) { oval(s * ex, ey, 11, 12, '#fff', 3); oval(s * ex + 5, ey - 4, 5, 6, INK, 0); }
    } else if (o.mood === 'wary') {
      for (const s of [-1, 1]) { oval(s * ex, ey, 11, 12, '#fff', 3); oval(s * ex - 6, ey + 2, 5, 6, INK, 0); }
    } else if (eat && o.puff > 0.6) for (const s of [-1, 1]) { stroke([[s * (ex + 9), ey - 7], [s * (ex - 6), ey], [s * (ex + 9), ey + 7]], 4); }
    else for (const s of [-1, 1]) { oval(s * ex, ey, 7, 9, INK, 0); oval(s * ex + 2, ey - 3, 2.4, 2.8, '#fff', 0); }

    oval(0, -23, 11, 8, INK, 0); oval(-3, -26, 3, 2, '#fff', 0);
    if (eat) oval(0, -2, 10, 6 + c * 4, '#d9656b', 3);
    else if (o.mood === 'innocent') oval(0, -5, 5, 5, '#d9656b', 3); // 휘파람
    else if (o.mood === 'scared') stroke([[-12, -4], [-6, -8], [0, -4], [6, -8], [12, -4]], 4);
    else { curve(-6, -11, 6, 7, 3); curve(6, -11, 6, 7, 3); }
    ctx.restore();
    if (o.mood === 'innocent') {
      const k = (time * 1.1) % 1;
      ctx.globalAlpha = 1 - k;
      text('♪', 262 + Math.sin(k * 6) * 6, 430 - k * 40, 26, '#fff');
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.ellipse(200, 366 + Math.sin(time * 4) * 2, 28, 8, 0, 0, TAU);
      ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 5; ctx.strokeStyle = '#ffd95c'; ctx.stroke();
    }
  }

  const paws = up => { for (const s of [-1, 1]) oval(200 + s * 58, TABLE - 1 - up, 18, 13, '#fdebcf', 4, 8 + s); };

  /* ---------- 고양이: 식탁 뒤에서 쑥 올라와 지켜본다 ---------- */
  // up: 올라온 정도 0~1, alarm: 경계심 0~1
  function cat(up, alarm, watching) {
    if (up <= 0) return;
    const x = 58 + (alarm > 0.5 ? Math.sin(time * 45) * 1.5 : 0), y = 505 + (1 - up) * 120;
    oval(x, y + 58, 38, 48, '#b9b3c9', 4, 2);
    for (const s of [-1, 1]) blob([[x + s * 12, y - 32], [x + s * 36, y - 58], [x + s * 42, y - 14]], '#b9b3c9', 4, 4 + s);
    oval(x, y, 45, 38, '#b9b3c9', 4, 3);
    for (const d of [-9, 0, 9]) stroke([[x + d, y - 34], [x + d * 0.8, y - 23]], 4, '#8d86a3');
    // 의심할수록 눈이 커지고 눈동자가 가늘어진다
    for (const s of [-1, 1]) {
      if (!watching) { curve(x + s * 18, y - 4, 8, 6, 4); continue; }
      oval(x + s * 18, y - 4, 11, 8 + alarm * 6, '#ffe66b', 3);
      oval(x + s * 18 + 4, y - 4, 5 - alarm * 2.5, 6 + alarm * 5, INK, 0);
    }
    oval(x, y + 9, 5, 3.5, '#ff9fb2', 0);
    if (alarm > 0.7) oval(x, y + 20, 6, 5, '#d9656b', 3); else { curve(x - 5, y + 14, 5, 5, 3); curve(x + 5, y + 14, 5, 5, 3); }
    if (!watching) return;
    // 경계심이 차오르는 느낌표
    const bx = x, by = y - 84;
    oval(bx, by, 21, 21, '#fffdf8', 4, 6);
    if (alarm > 0) {
      ctx.save();
      ctx.beginPath(); ctx.arc(bx, by, 19, 0, TAU); ctx.clip();
      ctx.fillStyle = alarm > 0.6 ? '#ff7d7d' : '#ffc93c';
      ctx.fillRect(bx - 21, by + 21 - alarm * 42, 42, 42);
      ctx.restore();
      oval(bx, by, 21, 21, null, 4, 6);
    }
    stroke([[bx, by - 10], [bx, by + 3]], 6); oval(bx, by + 11, 3.4, 3.4, INK, 0);
  }

  /* ---------- 식탁과 간식 ---------- */
  function table(left, right, bottom) {
    ctx.fillStyle = '#e8b985';
    ctx.fillRect(left, TABLE, right - left, bottom - TABLE);
    stroke([[left, TABLE], [right, TABLE]], 5);
    // 체크무늬 식탁보
    ctx.fillStyle = '#ffd1dc';
    ctx.fillRect(left, TABLE + 3, right - left, 88);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    for (let x = Math.floor(left / 44) * 44; x < right; x += 44) ctx.fillRect(x, TABLE + 3, 22, 88);
    for (let y = TABLE + 3; y < TABLE + 80; y += 44) ctx.fillRect(left, y, right - left, 22);
    stroke([[left, TABLE + 91], [right, TABLE + 91]], 4);
  }

  function treat(kind, x, y) {
    if (kind === 0) { // 쿠키
      oval(x, y, 17, 15, '#d99a55', 3, 3);
      for (const [a, b] of [[-6, -4], [5, -6], [1, 5]]) oval(x + a, y + b, 2.6, 2.6, '#7a4a30', 0);
    } else if (kind === 1) { // 문어 소시지
      for (const d of [-9, 0, 9]) stroke([[x + d * 0.7, y + 4], [x + d, y + 13]], 8), stroke([[x + d * 0.7, y + 4], [x + d, y + 13]], 4, '#f08a72');
      oval(x, y - 3, 12, 13, '#f08a72', 3, 4);
      oval(x - 4, y - 4, 1.8, 2, INK, 0); oval(x + 4, y - 4, 1.8, 2, INK, 0);
    } else if (kind === 2) { // 딸기 케이크
      box(x - 15, y - 6, 30, 20, 5, '#fff', 3);
      ctx.fillStyle = '#ffb7c5'; ctx.fillRect(x - 13, y + 2, 26, 5);
      oval(x, y - 10, 7, 7, '#f0606e', 3);
    } else { // 뼈다귀
      stroke([[x - 9, y], [x + 9, y]], 14);
      for (const s of [-1, 1]) for (const t of [-1, 1]) oval(x + s * 11, y + t * 5, 6, 6, '#fffaf0', 3);
      stroke([[x - 9, y], [x + 9, y]], 8, '#fffaf0');
    }
  }

  // left: 남은 양 0~1, clock: 남은 시간 0~1
  function plate(kind, left, clock, bounce) {
    const y = 588 - bounce * 26, urgent = clock < 0.3;
    oval(200, 592, 104, 25, '#fffdf8', 4, 7);
    oval(200, 590, 82, 16, '#f3ebe0', 0);
    const n = left * 5;
    for (let i = 0; i < 5; i++) {
      const size = Math.min(1, n - i);
      if (size <= 0.02) continue;
      ctx.save();
      ctx.translate(136 + i * 32, y - 8 + Math.abs(i - 2) * -1.5);
      const k = 0.45 + 0.55 * size;
      ctx.scale(k, k);
      treat(kind, 0, 0);
      ctx.restore();
    }
    const shake = urgent ? Math.sin(time * 40) * 1.5 : 0;
    box(110 + shake, 622, 180, 13, 7, '#f1e3d6', 3);
    if (clock > 0.02) box(110 + shake, 622, Math.max(13, 180 * clock), 13, 7, urgent ? '#ff7d7d' : '#8fd9a8', 3);
  }

  function crumb(x, y, r, color) { oval(x, y, r, r * 0.85, color, 1.5, r); }

  window.Draw = { begin, room, owner, dog, paws, cat, table, plate, text, crumb };
})();
