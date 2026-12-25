// 손그림 느낌의 캔버스 렌더링
(function () {
  'use strict';

  const INK = '#5b3a32';
  const TAU = Math.PI * 2;
  let ctx, time = 0, boil = 0;

  // 선이 살짝 떨리는 낙서 느낌
  const jit = (i, seed, amp) => Math.sin(i * 12.9898 + seed * 78.233 + boil * 37.7) * amp;

  function begin(c, t) { ctx = c; time = t; boil = Math.floor(t * 7) % 3; }

  function paint(fill, line = 4) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) { ctx.strokeStyle = INK; ctx.lineWidth = line; ctx.stroke(); }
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
      const a = i / 14 * TAU, w = jit(i, seed, Math.min(1.8, rx * 0.05));
      pts.push([x + Math.cos(a) * (rx + w), y + Math.sin(a) * (ry + w)]);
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

  function star(x, y, r, color) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU, k = i % 2 ? r * 0.35 : r;
      ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
    ctx.closePath();
    paint(color, 2);
  }

  // 김/연기 한 줄기
  function wisp(x, y, s, color, phase) {
    const k = (time * 0.9 + phase) % 1;
    ctx.globalAlpha = (1 - k) * 0.8;
    const top = y - k * s * 0.9;
    stroke([[x, top], [x + s * 0.12, top - s * 0.14], [x - s * 0.05, top - s * 0.28], [x + s * 0.07, top - s * 0.4]], Math.max(2, s * 0.09 * (0.5 + k)), color);
    ctx.globalAlpha = 1;
  }

  // 완성 타코야끼 (소스 + 가쓰오부시)
  function ball(x, y, r, gold, sauce = true, seed = 3) {
    oval(x, y, r, r * 0.94, gold ? '#f2a93b' : '#dd9a4c', Math.max(2, r * 0.13), seed);
    oval(x - r * 0.38, y - r * 0.3, r * 0.2, r * 0.13, 'rgba(255,238,190,.85)', 0);
    if (!sauce) return;
    stroke([[x - r * 0.6, y - r * 0.15], [x - r * 0.25, y - r * 0.55], [x + r * 0.05, y - r * 0.15], [x + r * 0.35, y - r * 0.55], [x + r * 0.62, y - r * 0.2]], r * 0.22, '#7a3b26');
    oval(x + r * 0.1, y - r * 0.5, r * 0.1, r * 0.1, '#7fc36b', 0);
    oval(x - r * 0.3, y - r * 0.4, r * 0.09, r * 0.09, '#7fc36b', 0);
  }

  function face(x, y, r, mood) {
    const eye = (dx) => {
      if (mood === 'sleep') stroke([[x + dx - r * 0.1, y], [x + dx + r * 0.1, y]], r * 0.09);
      else oval(x + dx, y, r * 0.09, r * 0.12, INK, 0);
    };
    eye(-r * 0.32); eye(r * 0.32);
    if (mood === 'happy') stroke([[x - r * 0.16, y + r * 0.2], [x, y + r * 0.34], [x + r * 0.16, y + r * 0.2]], r * 0.09);
    else if (mood === 'angry') {
      stroke([[x - r * 0.45, y - r * 0.28], [x - r * 0.18, y - r * 0.14]], r * 0.1);
      stroke([[x + r * 0.45, y - r * 0.28], [x + r * 0.18, y - r * 0.14]], r * 0.1);
      stroke([[x - r * 0.15, y + r * 0.34], [x, y + r * 0.22], [x + r * 0.15, y + r * 0.34]], r * 0.09);
    } else stroke([[x - r * 0.13, y + r * 0.26], [x + r * 0.13, y + r * 0.26]], r * 0.09);
  }

  // 칸 하나: 쇠판 구멍과 그 안의 반죽
  function cell(c, x, y, s, o) {
    const r = s * 0.4;
    oval(x, y, r * 1.14, r * 1.14, '#4a3f46', s * 0.05, c.col * 7 + c.row);
    oval(x, y + r * 0.08, r, r * 0.98, '#342c33', 0);
    if (c.state === 'empty') {
      if (o.gas) stroke([[x - r * 0.55, y - r * 0.45], [x - r * 0.72, y]], s * 0.03, 'rgba(255,255,255,.18)');
      return;
    }
    const seed = c.col * 3 + c.row * 11 + 2;
    const squash = o.squash > 0 ? Math.sin(o.squash * 14) * o.squash * 0.9 : 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1 + squash, 1 - squash);
    if (c.state === 'raw') {
      const k = o.progress;
      oval(0, 0, r * (0.8 + k * 0.16), r * (0.78 + k * 0.16), k > 0.6 ? '#ffe3a1' : '#fff0c4', s * 0.035, seed);
      oval(-r * 0.25, -r * 0.1, r * 0.13, r * 0.13, '#ef7a86', 0); // 문어
      oval(r * 0.28, r * 0.22, r * 0.09, r * 0.09, '#7fc36b', 0);
      if (o.gas && k > 0.35) for (let i = 0; i < 3; i++) {
        const b = (time * 1.7 + i * 0.37 + seed * 0.2) % 1;
        oval(Math.cos(i * 2.4 + seed) * r * 0.45, Math.sin(i * 2.4 + seed) * r * 0.45, r * 0.13 * b, r * 0.13 * b, '#fffaf0', 2);
      }
    } else if (c.state === 'flip') {
      // 뒤집을 때: 들썩이면서 가장자리가 갈색
      const late = o.progress > 0.6;
      ctx.rotate(Math.sin(time * (late ? 34 : 17) + seed) * (late ? 0.16 : 0.08));
      const hop = Math.abs(Math.sin(time * 9 + seed)) * r * 0.1;
      oval(0, -hop, r * 0.98, r * 0.94, late ? '#a86432' : '#cf8a45', s * 0.04, seed);
      oval(r * 0.04, -hop - r * 0.04, r * 0.68, r * 0.64, '#ffe9ae', 0, seed + 1);
      oval(-r * 0.2, -hop - r * 0.1, r * 0.13, r * 0.13, '#ef7a86', 0);
    } else if (c.state === 'back') {
      ball(0, 0, r * 0.92, false, false, seed);
      oval(0, r * 0.45, r * 0.55, r * 0.24 * (1 - o.progress * 0.7), '#ffe9ae', 0);
      face(0, -r * 0.05, r * 0.85, 'sleep');
    } else if (c.state === 'done') {
      const bob = Math.sin(time * 6 + seed) * r * 0.05;
      const dark = o.progress > 0.66;
      if (o.gold) oval(0, 0, r * (1.18 + Math.sin(time * 10) * 0.05), r * (1.14 + Math.sin(time * 10) * 0.05), 'rgba(255,215,80,.55)', 0);
      ball(0, bob, r * 0.95, o.gold, false, seed);
      if (dark) oval(0, bob + r * 0.3, r * 0.8, r * 0.5, 'rgba(80,35,20,.5)', 0);
      face(0, bob - r * 0.02, r * 0.85, dark ? 'angry' : 'happy');
      if (o.gold) for (let i = 0; i < 3; i++) {
        const a = time * 2.6 + i * TAU / 3;
        star(Math.cos(a) * r * 1.02, Math.sin(a) * r * 0.85, r * 0.2, '#fff27a');
      }
    } else { // burnt
      oval(0, 0, r * 0.9, r * 0.84, '#2a2024', s * 0.045, seed);
      for (const dx of [-0.32, 0.32]) {
        const e = r * 0.13;
        stroke([[dx * r - e, -e], [dx * r + e, e]], s * 0.04, '#f4efe8');
        stroke([[dx * r + e, -e], [dx * r - e, e]], s * 0.04, '#f4efe8');
      }
    }
    ctx.restore();
    if (c.state === 'burnt') { wisp(x - r * 0.3, y - r * 0.4, s * 0.8, '#57505a', 0); wisp(x + r * 0.3, y - r * 0.4, s * 0.8, '#57505a', 0.5); }
    else if (o.gas && c.state === 'done' && o.progress > 0.66) wisp(x, y - r * 0.7, s * 0.8, '#8a8087', seed * 0.13);
    else if (o.gas && (c.state === 'back' || c.state === 'done')) wisp(x, y - r * 0.8, s * 0.55, '#fff', seed * 0.13);
  }

  function flame(x, y, s, phase) {
    const h = s * (0.8 + Math.sin(time * 18 + phase) * 0.2);
    ctx.beginPath();
    ctx.moveTo(x - s * 0.4, y);
    ctx.quadraticCurveTo(x - s * 0.45, y - h * 0.6, x, y - h);
    ctx.quadraticCurveTo(x + s * 0.45, y - h * 0.6, x + s * 0.4, y);
    ctx.closePath();
    paint('#63b9ff', 2.5);
    oval(x, y - h * 0.25, s * 0.17, h * 0.22, '#e6f7ff', 0);
  }

  // 점화 손잡이. 꺼지면 들썩이며 번쩍인다
  function knob(x, y, r, on) {
    const pulse = on ? 1 : 1 + Math.abs(Math.sin(time * 7)) * 0.18;
    if (!on) oval(x, y, r * 1.5 * pulse, r * 1.5 * pulse, 'rgba(255,90,80,.35)', 0);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(on ? 0 : -1.4 + Math.sin(time * 22) * 0.18);
    oval(0, 0, r * pulse, r * pulse, on ? '#fffdf8' : '#ff7a6b', 4);
    box(-r * 0.17, -r * 0.85 * pulse, r * 0.34, r * 1.7 * pulse, r * 0.17, '#8b7d86', 3);
    ctx.restore();
    if (on) flame(x, y - r * 1.15, r * 0.7, 0);
  }

  const LOOKS = [
    { skin: '#ffd9bd', hair: '#6b4536', shirt: '#8fc7e8' }, { skin: '#f6c6a0', hair: '#2f2a35', shirt: '#a9d98a' },
    { skin: '#ffe2c9', hair: '#c9793d', shirt: '#f4a3b5' }, { skin: '#eebb94', hair: '#8a5a9a', shirt: '#f2c35b' },
  ];

  const HAIRS = ['#6b4536', '#2f2a35', '#c9793d', '#8a5a9a', '#e0b04a', '#b8b0b8'];
  const SHIRTS = ['#8fc7e8', '#a9d98a', '#f4a3b5', '#f2c35b', '#b9a6e8', '#ff9a76', '#8fd8c8'];
  const HATS = ['#ff7a6b', '#5fb0d8', '#ffd23f', '#7cc47c'];

  // 0~3은 기본 손님. 그 뒤는 머리 모양·모자·안경·옷 색을 섞는다
  function lookOf(n) {
    if (n < 4) return Object.assign({ style: 'round' }, LOOKS[n]);
    return {
      skin: LOOKS[n % 4].skin, hair: HAIRS[(n * 5 + 1) % 6], shirt: SHIRTS[(n * 3) % 7],
      style: ['round', 'bun', 'twin', 'spiky', 'bob'][n % 5],
      hat: [null, null, 'cap', 'beanie', 'ribbon', null][Math.floor(n / 4) % 6], hatColor: HATS[(n * 3 + 1) % 4],
      glasses: n % 7 === 3,
    };
  }

  // 얼굴 뒤에 깔리는 머리
  function hairBack(r, c, seed) {
    if (c.style === 'twin') for (const side of [-1, 1]) oval(side * r * 1.08, r * 0.2, r * 0.34, r * 0.46, c.hair, 3.5, seed + side);
    if (c.style === 'bun') oval(0, -r * 1.02, r * 0.36, r * 0.3, c.hair, 3.5, seed + 3);
    if (c.style === 'bob') box(-r * 1.14, -r * 0.3, r * 2.28, r * 1.1, r * 0.35, c.hair, 3.5);
    if (c.style === 'spiky' && !c.hat) // 모자와 겹치면 동물 귀처럼 보인다
      for (const k of [-0.36, 0, 0.36]) {
        ctx.beginPath();
        ctx.moveTo((k - 0.24) * r, -r * 0.95);
        ctx.lineTo(k * r * 1.3, -r * (k ? 1.4 : 1.55));
        ctx.lineTo((k + 0.24) * r, -r * 0.95);
        ctx.closePath();
        paint(c.hair, 3);
      }
  }

  // 모자와 리본. 말풍선을 가리지 않게 머리 높이 안에서
  function hat(r, c) {
    if (c.hat === 'cap') {
      box(-r * 0.78, -r * 1.2, r * 1.56, r * 0.6, r * 0.28, c.hatColor, 3.5);
      box(-r * 0.2, -r * 0.74, r * 1.34, r * 0.2, r * 0.09, c.hatColor, 3);
    } else if (c.hat === 'beanie') {
      box(-r * 0.86, -r * 1.2, r * 1.72, r * 0.62, r * 0.3, c.hatColor, 3.5);
      box(-r * 0.92, -r * 0.78, r * 1.84, r * 0.24, r * 0.1, '#fffdf8', 3);
      oval(0, -r * 1.22, r * 0.18, r * 0.16, '#fffdf8', 3);
    } else if (c.hat === 'ribbon') {
      for (const side of [-1, 1]) oval(r * 0.55 + side * r * 0.24, -r * 0.88, r * 0.24, r * 0.17, c.hatColor, 3);
      oval(r * 0.55, -r * 0.88, r * 0.12, r * 0.12, '#fffdf8', 2.5);
    }
  }

  // 손님 몸통+얼굴. (x, y)는 머리 중심. mood: happy | flat | angry | want | eat | joy
  function customer(x, y, r, look, seed, o) {
    const c = lookOf(look);
    const angry = o.mood === 'angry';
    const sq = o.chomp > 0 ? Math.sin(o.chomp * 24) * 0.12 : 0;
    // 몸통 (아래쪽은 가판대에 가려진다)
    box(x - r * 0.95, y + r * 0.6, r * 1.9, r * 1.8, r * 0.7, c.shirt, 3.5);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1 + sq, 1 - sq);
    hairBack(r, c, seed);
    oval(0, -r * 0.12, r * 1.08, r * 1.05, c.hair, 3.5, seed);
    oval(0, r * 0.08, r * (o.chomp > 0 ? 1 : 0.9), r * 0.86, angry ? '#ff9c8a' : c.skin, 3.5, seed + 1);
    const ey = r * 0.02;
    if (o.mood === 'want') {
      // 반짝이는 눈, 벌린 입, 침
      for (const dx of [-0.34, 0.34]) {
        oval(dx * r, ey, r * 0.19, r * 0.23, INK, 0);
        oval(dx * r - r * 0.06, ey - r * 0.08, r * 0.08, r * 0.08, '#fff', 0);
      }
      const open = 0.2 + Math.abs(Math.sin(time * 7 + seed)) * 0.1;
      oval(0, r * 0.47, r * 0.24, r * open, '#a8404a', 2.5);
      oval(r * 0.27, r * (0.6 + (time * 0.7 % 1) * 0.15), r * 0.07, r * 0.12, '#9fdcff', 1.5);
    } else if (o.mood === 'eat' || o.mood === 'joy') {
      for (const dx of [-0.32, 0.32]) stroke([[dx * r - r * 0.13, ey + r * 0.05], [dx * r, ey - r * 0.1], [dx * r + r * 0.13, ey + r * 0.05]], r * 0.1);
      if (o.mood === 'eat') oval(0, r * 0.42, r * 0.12, r * (0.05 + Math.abs(Math.sin(time * 22)) * 0.12), '#a8404a', 2);
      else oval(0, r * 0.4, r * 0.24, r * 0.18, '#a8404a', 2.5);
      for (const dx of [-0.58, 0.58]) oval(dx * r, r * 0.32, r * 0.17, r * 0.11, 'rgba(255,110,130,.6)', 0);
    } else face(0, r * 0.08, r, o.mood);
    if (c.glasses && !o.noGlasses) { // 동그란 안경
      for (const dx of [-0.34, 0.34]) oval(dx * r, ey, r * 0.27, r * 0.25, 'rgba(255,255,255,.18)', 2.5);
      stroke([[-r * 0.08, ey - r * 0.04], [r * 0.08, ey - r * 0.04]], r * 0.07);
    }
    hat(r, c);
    ctx.restore();
    // 손: 조를 때는 번갈아 흔든다
    for (const side of [-1, 1]) {
      const wave = o.mood === 'want' ? Math.sin(time * 11 + (side > 0 ? 3 : 0)) * r * 0.25 : 0;
      const up = o.mood === 'want' || o.mood === 'joy';
      oval(x + side * r * 1.12, y + r * (up ? 0.75 : 1.25) + wave, r * 0.27, r * 0.27, c.skin, 3, seed + side);
    }
    if (angry) {
      const ax = x + r * 0.85, ay = y - r * 0.9, a = r * 0.28;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
        stroke([[ax + dx * a, ay + dy * a * 0.25], [ax + dx * a * 0.25, ay + dy * a * 0.25], [ax + dx * a * 0.25, ay + dy * a]], r * 0.12, '#e8404f');
    }
  }

  // "이만큼 주세요" 말풍선. bottom은 꼬리 끝 높이
  function bubble(x, bottom, count, front, urgent, gold) {
    const per = 4, br = 7.5, gap = 16;
    const rows = Math.ceil(count / per), cols = Math.min(per, count);
    const w = Math.max(30, cols * gap + 10), h = rows * gap + 8;
    const pop = front ? 1 + Math.sin(time * 7) * 0.05 : 1;
    const fill = urgent && Math.sin(time * 16) > 0 ? '#ffc2c2' : gold ? '#ffe27a' : front ? '#fff6c9' : '#fff';
    ctx.save();
    ctx.translate(x, bottom);
    ctx.scale(pop, pop);
    box(-w / 2, -h - 7, w, h, 11, fill, front ? 4 : 3);
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.lineTo(0, 1);
    ctx.lineTo(6, -8);
    ctx.fillStyle = fill;
    ctx.fill();
    stroke([[-6, -7], [0, 1], [6, -7]], front ? 4 : 3);
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / per), inRow = Math.min(per, count - row * per);
      ball((i % per - (inRow - 1) / 2) * gap, -h - 7 + 4 + gap / 2 + row * gap, br, gold, true, i);
    }
    if (gold) for (const side of [-1, 1]) star(side * (w / 2 + 2), -h - 4 + Math.sin(time * 6 + side) * 3, 8, '#fff27a');
    ctx.restore();
  }

  // 단체 주문 말풍선: 몇 개인지와 팁
  function partyBubble(x, bottom, left, tip) {
    const w = 132, h = 50, pop = 1 + Math.sin(time * 7) * 0.05;
    ctx.save();
    ctx.translate(x, bottom);
    ctx.scale(pop, pop);
    box(-w / 2, -h - 7, w, h, 15, '#fff6c9', 4);
    ctx.beginPath();
    ctx.moveTo(-7, -8);
    ctx.lineTo(0, 1);
    ctx.lineTo(7, -8);
    ctx.fillStyle = '#fff6c9';
    ctx.fill();
    stroke([[-7, -7], [0, 1], [7, -7]], 4);
    ball(-33, -h + 12, 13, false, true, 2);
    text('×' + left, 18, -h + 12, 24, '#fff');
    coin(-36, -18, 7);
    text('+' + tip.toLocaleString('ko-KR'), 8, -18, 15, '#ffd23f');
    ctx.restore();
  }

  // 까다로운 손님: 선글라스
  function shades(x, y, r) {
    for (const side of [-1, 1]) box(x + side * r * 0.36 - r * 0.3, y - r * 0.16, r * 0.6, r * 0.36, r * 0.14, '#2f2a35', 2.5);
    stroke([[x - r * 0.08, y - r * 0.05], [x + r * 0.08, y - r * 0.05]], r * 0.09);
    stroke([[x - r * 0.52, y - r * 0.08], [x - r * 0.38, y + r * 0.08]], r * 0.07, '#fff');
  }

  // 먹방 손님: 턱받이와 몇 번째 접시인지
  function bib(x, y, r, round) {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.62, y + r * 0.82);
    ctx.lineTo(x + r * 0.62, y + r * 0.82);
    ctx.lineTo(x, y + r * 1.75);
    ctx.closePath();
    paint('#fffdf8', 3);
    oval(x, y + r * 1.12, r * 0.14, r * 0.14, '#ff6b6b', 0);
    if (round > 0) text(round + '접시!', Math.max(36, x - r * 2), y - r * 0.2, r * 0.75, '#ffd23f');
  }

  function patience(x, y, w, k) {
    box(x - w / 2, y, w, 10, 5, '#f1e3d6', 2.5);
    if (k > 0.02) box(x - w / 2, y, w * k, 10, 5, k < 0.25 ? '#ff5d6c' : k < 0.55 ? '#ffc93c' : '#8fd9a8', 0);
  }

  function coin(x, y, r) {
    oval(x, y, r, r, '#ffd23f', 2.5);
    oval(x, y, r * 0.6, r * 0.6, '#ffe58a', 1.5);
    stroke([[x, y - r * 0.3], [x, y + r * 0.3]], r * 0.18, '#c8911c');
  }

  function background(W, H, counterY, gas) {
    ctx.fillStyle = gas ? '#ffe7b8' : '#d9d3e6';
    ctx.fillRect(0, 0, W, H);
    // 포장마차 천막
    const n = Math.ceil(W / 56);
    for (let i = 0; i <= n; i++) {
      ctx.fillStyle = i % 2 ? '#fffaf0' : '#ff8f7d';
      ctx.fillRect(i * 56, 0, 56, 58);
      oval(i * 56 + 28, 58, 28, 13, i % 2 ? '#fffaf0' : '#ff8f7d', 3, i);
    }
    ctx.fillStyle = '#c98d5a';
    ctx.fillRect(0, counterY, W, H - counterY);
    stroke([[0, counterY], [W, counterY]], 5);
  }

  window.Draw = { INK, begin, paint, oval, box, stroke, text, star, wisp, ball, cell, flame, knob, customer, bubble, partyBubble, shades, bib, patience, coin, background };
})();
