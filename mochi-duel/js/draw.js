// 손그림 느낌의 캔버스 렌더링
(function () {
  'use strict';

  const INK = '#5b3a32';
  const TAU = Math.PI * 2;
  let ctx, boil = 0;

  // 선이 살짝 떨리는 낙서 느낌
  const jit = (i, seed, amp) => Math.sin(i * 12.9898 + seed * 78.233 + boil * 37.7) * amp;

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
      const a = i / 14 * TAU, w = jit(i, seed, Math.min(2.2, rx * 0.05));
      pts.push([x + Math.cos(a) * (rx + w), y + Math.sin(a) * (ry + w)]);
    }
    smooth(pts);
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

  // 외곽선 있는 굵은 막대 (창, 숟가락 손잡이)
  function stick(a, b, width, color) {
    stroke([a, b], width + 7);
    stroke([a, b], width, color);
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

  /* ---------- 배경: 디저트 마을 ---------- */
  function background(W, H, horizon, u, camX, angry) {
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, angry ? '#f6a6a0' : '#bfe6ff');
    sky.addColorStop(1, angry ? '#ffe0c2' : '#fff1f6');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizon + 2);

    // 옆으로 구르면 마을이 같이 돌아간다
    const wrap = (items, gap, depth, fn) => {
      const span = items * gap * u;
      for (let i = 0; i < items; i++) {
        let x = ((i * gap * u - camX * depth * u) % span + span) % span - gap * u;
        for (; x < W + gap * u; x += span) fn(x, i);
      }
    };
    wrap(5, 300, 40, (x, i) => {
      const y = (60 + (i % 3) * 45) * u;
      [[-38, 8, 34], [0, -6, 46], [40, 10, 30]].forEach(([dx, dy, r], k) =>
        oval(x + dx * u, y + dy * u, r * u, r * 0.7 * u, '#fff', 0, i + k));
    });
    wrap(6, 260, 80, (x, i) => {
      oval(x, horizon + 20 * u, 190 * u, (90 + (i % 3) * 35) * u, ['#c9ecc4', '#d8f0b8', '#bfe8d2'][i % 3], 3 * u, i);
    });
    wrap(6, 230, 130, (x, i) => {
      const w = (80 + (i % 2) * 24) * u, h = (70 + (i % 3) * 18) * u, top = horizon - h;
      ctx.beginPath();
      ctx.rect(x - w / 2, top, w, h + 6 * u);
      paint(['#ffe9c9', '#ffd9e4', '#e5dcff'][i % 3], 3.5 * u);
      // 크림 지붕
      smooth([[x - w * 0.68, top + 6 * u], [x - w * 0.3, top - 34 * u], [x, top - 56 * u],
              [x + w * 0.3, top - 34 * u], [x + w * 0.68, top + 6 * u], [x, top + 14 * u]]);
      paint(['#ff9fb2', '#c58a63', '#a7d8f0'][i % 3], 3.5 * u);
      oval(x, top - 60 * u, 9 * u, 9 * u, '#ff5d6c', 3 * u, i);
      oval(x, horizon - 18 * u, 14 * u, 22 * u, '#a8735a', 3 * u, i);
    });

    // 접시 모양 바닥
    ctx.fillStyle = '#ffe7b8';
    ctx.fillRect(0, horizon, W, H - horizon);
    stroke([[0, horizon], [W, horizon]], 4 * u);
    const depthLines = [0.06, 0.16, 0.32, 0.56, 0.9];
    depthLines.forEach(d => {
      const y = horizon + (H - horizon) * d;
      stroke([[0, y], [W, y]], 2 * u, 'rgba(190,130,80,.25)');
    });
    for (let i = -9; i <= 9; i++) {
      const off = i - (((camX % 1) + 1) % 1);
      stroke([[W / 2 + off * 70 * u, horizon], [W / 2 + off * 420 * u, H]], 2 * u, 'rgba(190,130,80,.25)');
    }
  }

  /* ---------- 찹쌀떡 용사 '말랑이' ---------- */
  function face(mood) {
    const eye = x => {
      if (mood === 'hurt') {
        const d = x < 0 ? 1 : -1;
        stroke([[x - 9 * d, -18], [x + 7 * d, -10], [x - 9 * d, -2]], 5);
      } else if (mood === 'happy') {
        stroke([[x - 10, -6], [x, -17], [x + 10, -6]], 5);
      } else {
        oval(x, -10, 8, mood === 'scared' ? 13 : 10, INK, 0);
        oval(x + 3, -14, 3, 3.5, '#fff', 0);
      }
    };
    eye(-26); eye(26);
    if (mood === 'determined') { stroke([[-40, -30], [-16, -24]], 5); stroke([[40, -30], [16, -24]], 5); }
    oval(-44, 8, 13, 8, 'rgba(255,120,140,.55)', 0);
    oval(44, 8, 13, 8, 'rgba(255,120,140,.55)', 0);
    if (mood === 'scared' || mood === 'hurt') oval(0, 11, 8, 10, '#e2646f', 4);
    else stroke([[-11, 6], [-5, 12], [0, 6], [5, 12], [11, 6]], 4);
    if (mood === 'hurt' || mood === 'cry') { // 눈물
      oval(-42, 1 + (boil % 3) * 3, 5, 9, '#8fd3ff', 2.5);
      oval(42, 1 + ((boil + 1) % 3) * 3, 5, 9, '#8fd3ff', 2.5);
    }
  }

  function cookie(x, y, r) {
    oval(x, y, r, r, '#e3a75c', 4.5, 9);
    oval(x, y, r * 0.78, r * 0.78, '#eeba72', 0, 3);
    [[-0.4, -0.3], [0.35, -0.42], [0.05, 0.1], [-0.38, 0.42], [0.45, 0.3]].forEach(([a, b], i) =>
      oval(x + a * r, y + b * r, r * 0.13, r * 0.11, '#7a4a33', 0, i));
  }

  function toothpick(hand, tip) {
    stick(hand, tip, 9, '#f2d29a');
    oval(tip[0], tip[1], 6, 6, '#fff3d6', 3);
    const bx = hand[0] * 0.4 + tip[0] * 0.6, by = hand[1] * 0.4 + tip[1] * 0.6;
    smooth([[bx, by], [bx - 38, by + 4], [bx - 28, by + 18], [bx - 40, by + 30], [bx + 2, by + 18]]);
    paint('#ff8fa3', 3);
  }

  // (x, y)는 발밑 중앙
  function hero(x, y, s, st) {
    const { action, t, dir, mood, time } = st;
    let sx = 1, sy = 1, lift = 0, spin = 0, reach = 0;
    const breathe = Math.sin(time * 4) * 0.025;
    sy += breathe; sx -= breathe;
    if (action === 'roll') {
      const p = Math.min(1, t / Logic.CFG.rollTime);
      spin = dir * p * TAU;
      lift = Math.sin(p * Math.PI) * 40;
    }
    if (action === 'thrust') {
      reach = Math.sin(Math.min(1, t / Logic.CFG.thrustTime) * Math.PI);
      sx += reach * 0.08; sy -= reach * 0.05;
    }
    if (action === 'hurt') {
      const w = Math.sin(t * 34) * 0.22 * Math.max(0, 1 - t / Logic.CFG.hurtTime);
      sx += w; sy -= w;
    }

    oval(x, y + 4, (92 - lift * 0.6) * s, 17 * s, 'rgba(120,70,40,.2)', 0);
    ctx.save();
    ctx.translate(x, y - lift * s);
    ctx.scale(s, s);
    if (spin) { ctx.translate(0, -68); ctx.rotate(spin); ctx.translate(0, 68); }
    ctx.scale(sx, sy);

    // 창: 평소엔 비스듬히, 찌를 땐 앞(보스 쪽)으로 쑥
    const hand = [-84 + reach * 40, -52 + reach * 44];
    const tip = [-150 + reach * 190, -170 + reach * 240];
    if (!reach) toothpick(hand, tip);

    oval(-32, -6, 24, 13, '#fff6f0', 4, 4);
    oval(32, -6, 24, 13, '#fff6f0', 4, 5);
    // 몸통: 아래가 퍼진 찹쌀떡
    smooth([[0, -146], [52, -134], [82, -94], [96, -40], [72, -8], [0, -4], [-72, -8], [-96, -40], [-82, -94], [-52, -134]]
      .map(([a, b], i) => [a + jit(i, 2, 1.8), b + jit(i, 6, 1.8)]));
    paint('#fffaf6', 5);
    oval(-46, -112, 16, 9, '#fff', 0);
    // 민트 두건과 새싹
    smooth([[-60, -128], [-30, -146], [0, -152], [30, -146], [60, -128], [30, -126], [0, -130], [-30, -126]]);
    paint('#86d9c0', 4);
    stroke([[0, -150], [2, -168]], 5);
    oval(-12, -172, 14, 8, '#9bd66b', 3.5, 7);
    oval(15, -176, 15, 9, '#9bd66b', 3.5, 8);

    ctx.translate(0, -68);
    face(mood);
    ctx.translate(0, 68);

    if (action === 'guard') cookie(0, -58, 82);
    else cookie(80, -44, 40);

    if (reach) toothpick(hand, tip);
    oval(hand[0], hand[1], 18, 16, '#fffaf6', 4, 11);
    ctx.restore();
  }

  /* ---------- 왕푸딩의 손 (화면 앞) ---------- */
  function spoon(hx, hy, tx, ty, s) {
    stick([hx, hy], [tx, ty], 30 * s, '#d9e2ee');
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(Math.atan2(ty - hy, tx - hx) + Math.PI / 2);
    oval(0, -62 * s, 72 * s, 98 * s, '#e8eff8', 5 * s, 13);
    oval(0, -66 * s, 50 * s, 72 * s, '#cfdaea', 3 * s, 14);
    stroke([[-30 * s, -96 * s], [-40 * s, -62 * s]], 9 * s, '#fff');
    ctx.restore();
  }

  function paw(x, y, s, seed) {
    stick([x, y + 260 * s], [x, y + 20 * s], 120 * s, '#ffd96a');
    oval(x, y, 96 * s, 82 * s, '#ffe27d', 5 * s, seed);
    [-56, 0, 56].forEach((d, i) => oval(x + d * s, y - 58 * s, 30 * s, 34 * s, '#ffe27d', 5 * s, seed + i));
    // 소매처럼 흘러내린 캐러멜
    smooth([[x - 82 * s, y + 72 * s], [x, y + 54 * s], [x + 82 * s, y + 72 * s], [x + 76 * s, y + 130 * s],
            [x + 36 * s, y + 104 * s], [x, y + 146 * s], [x - 40 * s, y + 108 * s], [x - 74 * s, y + 126 * s]]);
    paint('#b9713c', 5 * s);
  }

  // 왕푸딩의 얼굴 (HUD·결과 화면용). r은 대략 반지름.
  function bossFace(c, x, y, r, mood) {
    const prev = ctx;
    ctx = c;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r / 50, r / 50);
    smooth([[-30, -30], [0, -33], [30, -30], [40, 6], [50, 38], [0, 44], [-50, 38], [-40, 6]]);
    paint(mood === 'angry' ? '#ffb36b' : '#ffe27d', 4);
    smooth([[-32, -30], [0, -37], [32, -30], [36, -12], [22, -18], [12, -4], [0, -17], [-16, -12], [-26, -20], [-36, -11]]);
    paint('#b9713c', 3.5);
    smooth([[-18, -36], [-20, -54], [-8, -45], [0, -58], [8, -45], [20, -54], [18, -36]]);
    paint('#ffc93c', 3);
    if (mood === 'cry') {
      stroke([[-24, 6], [-10, 6]], 4); stroke([[10, 6], [24, 6]], 4);
      oval(-17, 17, 4, 8, '#8fd3ff', 2); oval(17, 17, 4, 8, '#8fd3ff', 2);
      stroke([[-10, 30], [0, 24], [10, 30]], 4);
    } else {
      oval(-17, 6, 5, 7, INK, 0); oval(17, 6, 5, 7, INK, 0);
      if (mood === 'angry') { stroke([[-28, -8], [-8, 1]], 5); stroke([[28, -8], [8, 1]], 5); oval(0, 24, 12, 9, '#a8434f', 3); }
      else if (mood === 'smug') stroke([[-12, 22], [0, 29], [14, 18]], 4);
      else stroke([[-10, 22], [0, 27], [10, 22]], 4);
    }
    ctx.restore();
    ctx = prev;
  }

  window.Draw = {
    begin(c, time) { ctx = c; boil = Math.floor(time * 6) % 3; },
    background, hero, spoon, paw, oval, stroke, text, bossFace, cookie,
  };
})();
