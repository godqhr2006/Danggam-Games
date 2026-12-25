// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic, BOARD = CFG.board;
  const BEST = 'half-half-best', SEEN = 'half-half-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], banner = null, slash = null, trail = [], known = new Set();
  let freeze = 0, flash = 0, shake = 0, munch = 0, bites = 0, coverK = 0, demo = null;

  const keys = {};
  let pen = null;              // 긋는 중인 선 { id, x0, y0, x, y }
  let kb = null, hold = 0;     // 키보드로 옮기는 칼 { ang, x, y }
  let look = 0;

  const readBest = () => { try { return +localStorage.getItem(BEST) || 0; } catch (e) { return 0; } };
  const writeBest = v => { try { localStorage.setItem(BEST, v); } catch (e) { /* 저장 불가 환경 */ } };
  const points = v => v.toLocaleString('ko-KR') + '점';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = k => 1 - Math.pow(1 - clamp(k, 0, 1), 3);

  // 480 × 640 놀이판을 화면에 맞춘다. 어느 기기에서나 난이도가 같다
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const s = Math.min(W / CFG.w, H / CFG.h);
    view = { s, x: (W - CFG.w * s) / 2, y: (H - CFG.h * s) * 0.55 };
    Draw.clear();
  }

  /* ---------- 흐름 ---------- */
  function show(name) {
    ['notes', 'title', 'help', 'pause', 'result'].forEach(id => $(id).hidden = id !== name);
  }

  function release() { pen = null; hold = 0; Object.keys(keys).forEach(k => { keys[k] = false; }); Logic.lift(game); trail = []; }

  const hurry = () => game.phase === 'cut' && game.order.left < 3;
  const music = () => Sound.startMusic(() => (hurry() ? 1.3 : game.phase === 'rush' ? 1.25 : 1) * Math.min(1.3, 1 + (game.lv - 1) * 0.03));

  function reset() {
    game = Logic.createGame();
    release();
    fx = []; parts = []; banner = slash = kb = demo = null; known = new Set();
    freeze = flash = shake = munch = bites = coverK = 0;
  }

  function start() {
    Sound.init();
    reset();
    mode = 'play';
    show(null);
    $('hud').hidden = false;
    hud();
    music();
  }

  function pause() {
    release();
    if (mode !== 'play') return;
    mode = 'paused';
    Sound.stopMusic();
    show('pause');
    $('resume').focus();
  }

  function resume() {
    Sound.init();
    mode = 'play';
    freeze = 0.5;
    show(null);
    music();
  }

  function finish() {
    mode = 'over';
    release();
    Sound.stopMusic();
    const best = readBest(), ended = game;
    if (ended.score > best) writeBest(ended.score);
    setTimeout(() => {
      if (mode !== 'over' || game !== ended) return;
      $('resultScore').textContent = points(ended.score);
      $('resultLv').textContent = `레벨 ${ended.lv} · 나눠 준 간식 ${ended.served}개 · 완벽 ${ended.perfects}번`;
      $('resultBest').textContent = ended.score > best ? '✨ 최고 기록 ✨' : '최고 ' + points(best);
      picture($('resultArt'), ended.score > best ? 'joy' : 'cry');
      show('result');
      $('again').focus();
    }, 1700);
  }

  /* ---------- 이벤트 → 연출 ---------- */
  function popup(str, x, y, color, size = 28, life = 0.9, still = false) {
    const half = str.length * size * 0.45; // 글자가 화면 밖으로 잘리지 않게
    fx.push({ str, x: clamp(x, Math.min(half, 240), Math.max(CFG.w - half, 240)), y, color, size, life, still, t: 0 });
  }

  function spray(x, y, n, colors, power, shape) {
    if (parts.length > 200) n = Math.ceil(n / 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.35 + Math.random()) * power;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.6, shape, r: 3 + Math.random() * 4,
        color: colors[i % colors.length], t: 0, life: 0.35 + Math.random() * 0.4 });
    }
  }
  // 칼이 지나간 자리를 따라 즙이 튄다
  function juice(food, x1, y1, x2, y2, n) {
    const len = Math.hypot(x2 - x1, y2 - y1), k = Math.min(1, 200 / len), mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    for (let i = 0; i < n; i++) { const t = (Math.random() - 0.5) * k; spray(mx + (x2 - x1) * t, my + (y2 - y1) * t, 1, JUICE[food], 190); }
  }
  const JUICE = { melon: ['#ff6f69', '#ffb1ad'], cookie: ['#e8b36b', '#7a4a35'], egg: ['#ffc93c', '#fff'], pear: ['#fff7d6', '#d9dd62'], strawberry: ['#ff5d62', '#ffd0cc'],
    fish: ['#7b3f3a', '#eeb163'], mushroom: ['#fff3df', '#f0716a'], pizza: ['#ffd267', '#e2574c'], carrot: ['#ff9c42', '#ffd596'], banana: ['#fff3c4', '#ffdd4a'],
    donut: ['#ff9fb8', '#f8dca8'], avocado: ['#cfe08a', '#eef0b4'], cake: ['#fff', '#ffd9e2'] };

  function buzz(ms) {
    if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(ms);
  }

  function bump(id, cls) {
    const el = $(id);
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  }

  const seats = n => n === 3 ? [88, 240, 392] : [128, 352];
  const HINT = { ratio: '큰 친구는 더 많이!', pit: '딱딱한 씨는 피해요', berry: '딸기 수도 똑같이!', three: '셋이서, 두 번 싹둑!', cover: '모양을 잘 봐 둬요!' };
  const WORD = {
    perfect: ['완벽 반반!', '#fff27a', 50], great: ['딱 좋아!', '#b9f0c4', 42], good: ['좋아!', '#fff', 36], ok: ['음… 봐줄게', '#e6d8cc', 30],
  };

  function handle(e) {
    const live = mode === 'play';
    if (live) Sound.play(e);
    switch (e.type) {
      case 'order': {
        kb = null; coverK = 0;
        const what = e.kind !== 'plain' ? e.kind : e.goals[0] !== e.goals[1] ? 'ratio' : null;
        if (live && what && !known.has(what)) { known.add(what); popup(HINT[what], 240, 624, '#fff27a', 25, 2.8, true); }
        break;
      }
      case 'cut':
        slash = { ...e, t: 0 };
        freeze = 0.05;
        juice(e.food, e.x1, e.y1, e.x2, e.y2, 16);
        if (live) buzz(18);
        break;
      case 'slice':
        slash = { ...e, t: 0 };
        juice(e.food, e.x1, e.y1, e.x2, e.y2, 14);
        popup(e.grade === 'perfect' ? '완벽!' : e.grade === 'ok' ? '삐뚤!' : '+' + e.points, e.x, e.y - 46, WORD[e.grade][1], e.grade === 'perfect' ? 34 : 25, 0.8);
        if (live) buzz(12);
        break;
      case 'all':
        popup('싹쓸이! +' + e.points, 240, 250, '#fff27a', 46, 1.4);
        spray(240, 300, 30, ['#fff27a', '#ff8fa3', '#b9f0c4'], 380, 'star');
        break;
      case 'clang':
        shake = 0.2; freeze = 0.07;
        spray(e.x, e.y, 12, ['#fff27a', '#fff'], 260, 'star');
        popup('깡!', e.x, e.y - 40, '#fff27a', 44, 0.8);
        if (live) buzz([25, 20, 25]);
        break;
      case 'swish':
        popup('휙~', 240, 420, '#fff', 26, 0.5);
        break;
      case 'share': {
        const [str, color, size] = WORD[e.grade], even = game.order.goals.every(v => v === game.order.goals[0]);
        popup(e.grade === 'perfect' && !even ? '완벽해!' : str, 240, 396, color, size, 1.05, true);
        popup('+' + e.points, 240, 446, '#fff', 28, 1.05, true);
        if (e.combo > 1) popup('×' + e.combo + ' 연속', 240, 488, '#ffb27a', 22 + Math.min(10, e.combo), 1.05, true);
        if (e.grade === 'perfect') { flash = 0.25; spray(240, 400, 26, ['#fff27a', '#ff8fa3', '#fff'], 340, 'star'); if (live) buzz(40); }
        if (e.grade === 'perfect' || e.grade === 'great') seats(game.order.goals.length).forEach(x => spray(x, 130, 5, ['#ff8fa3'], 170, 'heart'));
        break;
      }
      case 'bad':
        popup(e.berries ? '이게 뭐야!' : '딸기가 달라!', 240, 410, '#8fd3f5', 40, 1.1, true);
        if (live) { bump('lives', 'hit'); buzz([50, 40, 50]); }
        break;
      case 'late':
        popup('너무 늦어!', 240, 410, '#8fd3f5', 40, 1.1, true);
        release();
        if (live) { bump('lives', 'hit'); buzz([50, 40, 50]); }
        break;
      case 'heal':
        popup('♥ 하트 하나 더!', 240, 540, '#ff9fb0', 30, 1.2);
        break;
      case 'level': banner = { str: '레벨 ' + e.lv + '!', t: 0 }; break;
      case 'rush':
        kb = null; release();
        popup('간식 소나기!', 240, 420, '#fff27a', 48, 1.3, true);
        break;
      case 'over': if (live) finish(); break;
    }
  }

  /* ---------- 장면 ---------- */
  function moodOf(i) {
    const o = game.order, r = game.result, t = game.t;
    if (game.phase === 'rush') return 'joy';
    if (!r) return game.phase === 'cut' ? (o.left < 3 ? 'sulk' : 'want') : 'wow';
    if (r.grade === 'late') return i % 2 ? 'cry' : 'sulk';
    if (!r.shown) return 'wow';
    const goal = o.goals[i] / o.goals.reduce((a, b) => a + b, 0) * 100;
    if (r.grade === 'bad') return !r.berries ? 'cry' : r.shares[i] < goal ? 'cry' : 'wow';
    return t > 0.95 ? 'eat' : r.grade === 'ok' && r.shares[i] < goal ? 'sulk' : 'joy';
  }

  function drawFriends() {
    const o = game.order, n = o.friends.length, r = game.result, back = game.phase === 'judge' && !game.over ? clamp((game.t - CFG.judge + 0.25) / 0.25, 0, 1) : 0;
    const come = game.phase === 'enter' ? 1 - ease(game.t / CFG.enter) : back;
    ctx.save();
    ctx.beginPath(); ctx.rect(-2000, -2000, 4960, 2213); ctx.clip(); // 조리대 뒤에 서 있다
    const even = o.goals.every(v => v === o.goals[0]); // 똑같이 나눌 때는 작은 친구도 크게
    o.friends.forEach((f, i) => {
      const small = f.kind === 'chick' || f.kind === 'mouse';
      const x = seats(n)[i], mood = moodOf(i), hop = mood === 'joy' ? Math.abs(Math.sin(time * 11 + i)) * 12 : 0;
      const wob = mood === 'sulk' ? Math.sin(time * 30) * 1.4 : 0;
      Draw.friend(x + wob, (small && even ? 126 : 134) + come * 160 - hop + Math.sin(time * 2.4 + i * 2) * 1.5, f.kind, { mood, t: time, bite: bites * 22, look: clamp((look - x) / 160, -1, 1), size: (n === 3 ? 0.9 : 1.04) * (small && even ? 1.25 : 1) });
    });
    ctx.restore();
    if (game.phase === 'rush') return;
    o.friends.forEach((f, i) => {
      const x = seats(n)[i];
      Draw.plate(x, 230, 50, even ? null : String(f.want));
      if (r && r.shown && r.shares.length) {
        const goal = o.goals[i] / o.goals.reduce((a, b) => a + b, 0) * 100, off = Math.abs(r.shares[i] - goal);
        if (game.t < CFG.judge - 0.2) Draw.text(r.shares[i].toFixed(1) + '%', x, 296, 25 * (1 + Math.max(0, CFG.verdict + 0.12 - game.t) * 3), off <= CFG.great ? '#b9f0c4' : off <= CFG.good ? '#fff27a' : '#ff9fa0');
      }
    });
  }

  function drawFood() {
    const o = game.order, f = o.food, r = game.result, n = o.goals.length;
    const drop = game.phase === 'enter' ? 1 - ease(game.t / CFG.enter) : 0;
    if (o.move && !(r && game.t > 0.3)) Draw.tray(o.move, o.move === 'spin' ? BOARD.x : f.x, BOARD.y, f.rot, time);
    if (!o.lines.length) {
      if (r && r.grade === 'late') { ctx.globalAlpha = clamp(1 - game.t * 1.4, 0, 1); Draw.food(f, { dy: game.t * 60 }); ctx.globalAlpha = 1; return; }
      const sq = game.phase === 'cut' ? Math.max(0, 0.16 - game.t) : 0; // 놓일 때 살짝 눌린다
      ctx.save();
      ctx.translate(BOARD.x, BOARD.y + 110); ctx.scale(1 + sq, 1 - sq); ctx.translate(-BOARD.x, -BOARD.y - 110);
      Draw.food(f, { dy: -drop * 420, shade: !drop });
      ctx.restore();
    } else o.pieces.forEach(p => {
      const about = [p.cx, p.cy], from = [p.cx + p.ox, p.cy + p.oy];
      if (game.phase !== 'judge') { Draw.food(f, { planes: p.planes, open: true, at: from, about }); return; }
      const pop = 1 + Math.max(0, 0.12 - game.t) * 0.5, k = ease((game.t - 0.2) / 0.38), x = seats(n)[p.who];
      let size = (1 - k) * pop + k * (n === 3 ? 0.42 : 0.5), y = from[1] + (222 - from[1]) * k - Math.sin(k * Math.PI) * 40;
      const eat = r.grade !== 'bad' && r.shown ? clamp((game.t - 0.95) / 0.6, 0, 1) : 0;
      if (eat >= 1) return;
      size *= 1 - Math.ceil(eat * 4) / 4 * 0.75; y -= eat * 34;
      const slide = 1 + (1 - k) * 0.6 * Math.min(1, game.t * 6); // 잘리자마자 옆으로 벌어진다
      const x0 = p.cx + p.ox * slide;
      Draw.food(f, { planes: p.planes, open: true, at: [x0 + (x - x0) * k, y], about, size, tilt: Math.sin(k * Math.PI) * 0.25, shade: k < 0.05 });
    });
    if (o.type === 'cover' && coverK > 0) Draw.cloth(f.x, f.y, coverK, time);
  }

  function drawRush() {
    for (const it of game.rush.items) {
      if (it.state === 'fly') Draw.food(it.food, { shade: false });
      else if (it.state === 'cut') {
        const t = game.t - it.cutAt;
        ctx.globalAlpha = clamp((0.9 - t) * 3, 0, 1);
        it.pieces.forEach(p => Draw.food(it.food, { planes: p.planes, open: true, shade: false, about: [p.cx, p.cy], tilt: p.dir * t * 1.6,
          at: [p.cx + p.nx * (12 + t * 150), p.cy + p.ny * (12 + t * 150) + t * t * 420 - t * 60] }));
        ctx.globalAlpha = 1;
      }
    }
  }

  const kbLine = () => { const x = Math.cos(kb.ang) * 700, y = Math.sin(kb.ang) * 700; return [kb.x - x, kb.y - y, kb.x + x, kb.y + y]; };

  // 자를 자리: 도마를 가로지르는 점선과 칼
  function drawAim() {
    if (mode === 'over' || (game.phase !== 'cut' && game.phase !== 'rush')) return;
    let l = null;
    if (pen && game.phase === 'cut') {
      const dx = pen.x - pen.x0, dy = pen.y - pen.y0, d = Math.hypot(dx, dy);
      if (d < 14) { Draw.oval(pen.x0, pen.y0, 6, 6, '#fff', 3); return; }
      l = { x: pen.x, y: pen.y, ang: Math.atan2(dy, dx), ready: d >= 30, solid: [pen.x0, pen.y0] };
    } else if (kb) l = { x: kb.x + Math.cos(kb.ang) * 178, y: kb.y + Math.sin(kb.ang) * 178, ang: kb.ang, ready: true, solid: null };
    if (!l) return;
    const c = Math.cos(l.ang), s = Math.sin(l.ang);
    ctx.save();
    ctx.globalAlpha = l.ready ? 1 : 0.4;
    ctx.setLineDash([13, 11]);
    Draw.stroke([[l.x - c * 460, l.y - s * 460], [l.x + c * 460, l.y + s * 460]], 7, 'rgba(91,58,50,.55)');
    Draw.stroke([[l.x - c * 460, l.y - s * 460], [l.x + c * 460, l.y + s * 460]], 3.5, '#fff');
    ctx.setLineDash([]);
    if (l.solid) { Draw.stroke([l.solid, [l.x, l.y]], 6, 'rgba(91,58,50,.8)'); Draw.stroke([l.solid, [l.x, l.y]], 3, '#fff'); }
    Draw.knife(l.x, l.y, l.ang, 0.85);
    ctx.restore();
  }

  function drawTimer() {
    const o = game.order, k = game.phase === 'cut' ? clamp(o.left / o.time, 0, 1) : game.phase === 'enter' ? 1 : 0;
    if (!k) return;
    const urgent = o.left < 3 && game.phase === 'cut', w = 336, wob = urgent ? Math.sin(time * 40) * 1.5 : 0;
    Draw.roundBox(72 + wob, 588, w, 17, 8, '#fffdf8', 3.5);
    if (k > 0.03) Draw.roundBox(74 + wob, 590, Math.max(12, (w - 4) * k), 13, 6, urgent ? '#ff6f69' : k < 0.5 ? '#ffc93c' : '#8fd17a', 0);
  }

  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr);
    Draw.background(W, H, view);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    if (shake > 0) ctx.translate(Math.sin(time * 70) * shake * 16, 0);

    drawFriends();
    if (game.phase === 'rush') drawRush(); else { drawTimer(); drawFood(); }
    if (slash) { // 칼이 번쩍
      const k = slash.t / 0.18, len = Math.hypot(slash.x2 - slash.x1, slash.y2 - slash.y1) || 1, dx = (slash.x2 - slash.x1) / len, dy = (slash.y2 - slash.y1) / len;
      const mx = (slash.x1 + slash.x2) / 2, my = (slash.y1 + slash.y2) / 2, L = 230, w = 11 * (1 - k);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(mx - dx * L, my - dy * L); ctx.lineTo(mx - dy * w, my + dx * w); ctx.lineTo(mx + dx * L, my + dy * L); ctx.lineTo(mx + dy * w, my - dx * w); ctx.fill();
    }
    if (trail.length > 1) for (let i = 1; i < trail.length; i++) {
      const k = 1 - (time - trail[i].t) / 0.16;
      if (k > 0) Draw.stroke([[trail[i - 1].x, trail[i - 1].y], [trail[i].x, trail[i].y]], 11 * k, '#fff');
    }
    drawAim();

    parts.forEach(p => {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      if (p.shape === 'heart') Draw.heart(p.x, p.y, p.r * 1.4, p.color, 1.5);
      else if (p.shape === 'star') Draw.star(p.x, p.y, p.r * 1.5, p.color, 1.5, p.t * 8);
      else Draw.oval(p.x, p.y, p.r, p.r * 0.85, p.color, 1.5, p.r);
    });
    fx.forEach(f => {
      ctx.globalAlpha = clamp((f.life - f.t) * 5, 0, 1);
      Draw.text(f.str, f.x, f.y - (f.still ? 0 : f.t * 38), f.size * (1 + Math.max(0, 0.12 - f.t) * 4), f.color);
    });
    if (banner) {
      ctx.globalAlpha = clamp((1.5 - banner.t) * 3, 0, 1);
      Draw.text(banner.str, 240, 330, 52 * (1 + Math.max(0, 0.2 - banner.t) * 2), '#ffb27a');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (flash > 0) { ctx.fillStyle = `rgba(255,250,225,${flash})`; ctx.fillRect(0, 0, W, H); }
  }

  function hud() {
    const { score, lv, served, lives } = game;
    const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    if ($('score').textContent !== points(score)) { $('score').textContent = points(score); bump('score', 'bump'); }
    set('lv', 'Lv.' + lv);
    set('lives', '♥'.repeat(lives) + '<i>' + '♥'.repeat(CFG.lives - lives) + '</i>');
    const from = Logic.levelAt(lv).at, to = Logic.levelAt(lv + 1).at;
    $('goalBar').style.width = clamp((served - from) / (to - from), 0, 1) * 100 + '%';
  }

  function animate(dt) {
    flash = Math.max(0, flash - dt * 1.2); shake = Math.max(0, shake - dt);
    if (slash && (slash.t += dt) > 0.18) slash = null;
    trail = trail.filter(p => time - p.t < 0.16);
    parts = parts.filter(p => {
      p.vy += 700 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      return (p.t += dt) < p.life;
    });
    fx = fx.filter(f => (f.t += dt) < f.life);
    if (banner && (banner.t += dt) > 1.5) banner = null;
    bites += dt;
    coverK = Logic.covered(game) ? Math.min(1, coverK + dt * 4) : Math.max(0, coverK - dt * 6);
    if (game.phase === 'judge' && game.result.shown && !game.over && game.result.points && game.t > 0.95 && game.t < 1.5 && (munch -= dt) <= 0) {
      munch = 0.15;
      if (mode === 'play') Sound.play({ type: 'munch' });
      seats(game.order.goals.length).forEach(x => spray(x, 178, 2, JUICE[game.order.food.kind], 90));
    }
  }

  const newKnife = () => ({ ang: Math.PI / 2, x: game.phase === 'rush' ? 240 : 150, y: BOARD.y - (game.phase === 'rush' ? 70 : 0) });

  // 화살표를 누르고 있으면 천천히 시작해 빨라진다 (살짝 누르면 조금만)
  function steer(dt) {
    const move = (keys.right || 0) - (keys.left || 0), turn = (keys.down || 0) - (keys.up || 0);
    if (!move && !turn) { hold = 0; return; }
    if (game.phase !== 'cut' && game.phase !== 'rush') return;
    if (!kb) kb = newKnife();
    hold += dt;
    const k = Math.min(1, 0.2 + hold * 1.6);
    kb.ang += turn * 2.1 * k * dt;
    // 칼이 누운 방향의 옆으로 움직인다. 오른쪽 화살표는 늘 오른쪽(누워 있으면 아래쪽)
    let nx = Math.sin(kb.ang), ny = -Math.cos(kb.ang);
    if (nx < -0.05 || (Math.abs(nx) <= 0.05 && ny < 0)) { nx = -nx; ny = -ny; }
    kb.x = clamp(kb.x + nx * move * 300 * k * dt, 60, 420);
    kb.y = clamp(kb.y + ny * move * 300 * k * dt, 250, 590);
  }

  function act(l) { return game.phase === 'rush' ? Logic.chop(game, ...l) : Logic.cut(game, ...l); }

  function auto() { // 타이틀 뒤에서 혼자 나눠 주기
    if (game.phase === 'cut') {
      if (!demo) { const l = Logic.aim(game, () => (Math.random() - 0.5) * 0.07); demo = { t: game.t, l, n: game.order.pieces.length }; }
      const { a, b } = demo.l, k = clamp((game.t - demo.t - 0.7) / 0.6, 0, 1), m = 0.12;
      const at = q => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q], p = at(m), q = at(m + (1 - 2 * m) * k);
      pen = k ? { x0: p[0], y0: p[1], x: q[0], y: q[1] } : null;
      if (game.t - demo.t > 1.5) { Logic.cut(game, ...a, ...b); pen = demo = null; }
    } else { demo = pen = null; }
    if (game.phase === 'rush') game.rush.items.forEach(it => { if (it.state === 'fly' && it.food.y < 380 && Math.random() < 0.1) { const l = Logic.lineFor(it.food, Math.random() * 3, 0.5); Logic.chop(game, ...l.a, ...l.b); } });
  }

  function play(dt) {
    const demoing = mode === 'title';
    if (demoing) auto(); else steer(dt);
    Logic.step(game, dt);
    look = pen ? pen.x : kb ? kb.x : game.phase === 'cut' ? game.order.food.x + Math.sin(time * 0.8) * 60 : 240;
    game.events.splice(0).forEach(handle);
    if (demoing && (game.over || game.lives < 2)) reset();
    else if (!demoing) hud();
  }

  function frame(now) {
    const dt = Math.min(1 / 30, (now - last) / 1000 || 0);
    last = now;
    if (mode !== 'paused') {
      time += dt;
      animate(dt);
      if (freeze > 0) freeze -= dt;
      else if (mode === 'over') game.t = Math.min(game.t + dt, CFG.judge - 0.3);
      else play(dt);
    }
    scene();
    requestAnimationFrame(frame);
  }

  /* ---------- 입력: 긋기 · 키보드 ---------- */
  const spot = e => ({ x: (e.clientX - view.x) / view.s, y: (e.clientY - view.y) / view.s });

  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (mode !== 'play' || pen || e.button > 0) return;
    const p = spot(e);
    kb = null;
    pen = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y };
    if (game.phase === 'rush') { Logic.lift(game); Logic.swipe(game, p.x, p.y); trail = [{ ...p, t: time }]; } else if (game.phase === 'cut') Sound.play({ type: 'grab' });
  });
  window.addEventListener('pointermove', e => {
    if (mode !== 'play' || !pen || pen.id !== e.pointerId) return;
    const all = e.getCoalescedEvents && game.phase === 'rush' ? e.getCoalescedEvents() : [];
    (all.length ? all : [e]).forEach(q => {
      const p = spot(q);
      pen.x = p.x; pen.y = p.y;
      if (game.phase === 'rush') { Logic.swipe(game, p.x, p.y); trail.push({ ...p, t: time }); }
    });
  });
  window.addEventListener('pointerup', e => {
    if (!pen || pen.id !== e.pointerId) return;
    const p = pen, end = spot(e);
    pen = null;
    if (mode !== 'play') return;
    if (game.phase === 'rush') { Logic.lift(game); return; }
    if (Math.hypot(end.x - p.x0, end.y - p.y0) >= 30) act([p.x0, p.y0, end.x, end.y]); // 살짝 건드린 건 취소
  });
  window.addEventListener('pointercancel', e => { if (pen && pen.id === e.pointerId) { pen = null; Logic.lift(game); } });
  document.addEventListener('contextmenu', e => e.preventDefault());

  const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
    } else if (mode === 'play' && KEYS[e.code]) {
      e.preventDefault();
      keys[KEYS[e.code]] = 1;
      if (!pen) steer(1 / 60);
    } else if (mode === 'play' && e.code === 'Space') {
      e.preventDefault();
      if (e.repeat || pen) return;
      if (!kb) { if (game.phase !== 'rush') return; kb = newKnife(); }
      act(kbLine());
    }
  });
  window.addEventListener('keyup', e => { if (KEYS[e.code]) keys[KEYS[e.code]] = 0; });

  /* ---------- 타이틀·설명 그림: 게임에서 쓰는 그림 그대로 ---------- */
  function sketch(cv, fn) {
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cv.width, cv.height);
    Draw.begin(c, 0.1);
    c.save();
    fn(c);
    c.restore();
    Draw.begin(ctx, time, dpr);
  }
  // 늘 같은 모양의 간식 하나. ang로 자르면 조각 둘
  function sample(kind, { rot = 0, ang = null, share = 0.5 } = {}) {
    const food = Logic.makeFood({ rng: () => 0.5 }, kind);
    food.rot = rot; food.ox = food.oy = 0;
    const whole = Logic.piece(food, []);
    return { food, pieces: ang === null ? [whole] : Logic.split(food, whole, Logic.lineFor(food, ang, share)) };
  }
  function put({ food, pieces }, x, y, size, gap = 0) {
    pieces.forEach(p => { const d = Math.hypot(p.cx, p.cy) || 1; Draw.food(food, { planes: p.planes, open: pieces.length > 1, shade: false, about: [0, 0], at: [x + p.cx / d * gap, y + p.cy / d * gap], size }); });
  }
  function picture(cv, mood) {
    sketch(cv, c => {
      Draw.friend(78, 84, 'bear', { mood, size: 1.15, look: 1, t: 0.2 });
      Draw.friend(322, 84, 'rabbit', { mood, size: 1.15, look: -1, t: 0.2 });
      c.fillStyle = '#fffdf8'; c.fillRect(0, 166, 400, 40);
      put(sample('melon', { ang: Math.PI / 2, share: mood === 'cry' ? 0.3 : 0.5 }), 200, 118, 0.62, 12);
    });
  }
  function help() {
    Sound.init();
    const dash = (x1, y1, x2, y2) => c => { c.setLineDash([8, 7]); Draw.stroke([[x1, y1], [x2, y2]], 5); c.setLineDash([]); };
    const PICS = {
      drag: c => { put(sample('pear'), 50, 58, 0.42); dash(8, 70, 80, 40)(c); Draw.knife(74, 43, -0.4, 0.42); },
      half: () => { put(sample('melon', { ang: Math.PI / 2 }), 56, 56, 0.42, 9); },
      ratio: () => { Draw.friend(34, 48, 'bear', { mood: 'joy', size: 0.6 }); Draw.friend(88, 58, 'chick', { mood: 'joy', size: 0.6 }); Draw.text('2', 32, 96, 25, '#ffd23c'); Draw.text('1', 88, 96, 25, '#ffd23c'); },
      pit: c => { const s = sample('avocado'); s.food.pit = [0, 34]; put(s, 38, 50, 0.38); c.translate(78, 78); c.scale(1.35, 1.35); Draw.berry(0, 0); },
      rush: () => { put(sample('donut'), 34, 72, 0.25); put(sample('strawberry', { ang: -0.7 }), 76, 38, 0.27, 8); Draw.stroke([[44, 70], [108, 8]], 4, '#ffb27a'); },
    };
    document.querySelectorAll('#help canvas').forEach(cv => sketch(cv, PICS[cv.dataset.pic]));
    $('helpOk').textContent = mode === 'paused' ? '계속하기' : mode === 'over' ? '돌아가기' : '시작!';
    show('help');
    $('helpOk').focus();
  }
  const seen = () => { try { return !!localStorage.getItem(SEEN); } catch (e) { return false; } };

  $('startBtn').onclick = () => seen() ? start() : help();
  $('helpBtn').onclick = $('pauseHelp').onclick = $('resultHelp').onclick = help;
  $('helpOk').onclick = () => {
    try { localStorage.setItem(SEEN, '1'); } catch (e) { /* 저장 불가 환경 */ }
    if (mode === 'paused') resume(); else if (mode === 'over') show('result'); else start();
  };
  $('again').onclick = $('restart').onclick = start;
  $('resume').onclick = resume;
  $('notesOk').onclick = () => { show('title'); $('startBtn').focus(); };
  $('pauseBtn').onclick = e => { e.currentTarget.blur(); pause(); };
  $('muteBtn').onclick = e => {
    Sound.init();
    const muted = Sound.toggleMute();
    e.currentTarget.textContent = muted ? '🔇' : '🔊';
    e.currentTarget.blur();
  };
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('resize', resize);

  resize();
  picture($('logo'), 'joy');
  requestAnimationFrame(frame);
})();
