// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic, PULL = 120; // PULL: 끝까지 당기는 거리
  const BEST = 'hamster-shot-best', SEEN = 'hamster-shot-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], trail = [], banner = null;
  let freeze = 0, shake = 0, held = null, slow = false;
  const aim = { angle: 0, power: 0.7, on: false }, keys = {}; // on: 겨누는 중(점선을 보여 준다)
  const ham = { sq: 0, yum: 0, rot: 0, big: 1, bed: 0 }; // 찌그러짐, 우물우물, 기울기, 커지는 순간
  const wob = {}; // 부딪힌 쿠키와 젤리의 흔들림

  const readBest = () => { try { return +localStorage.getItem(BEST) || 0; } catch (e) { return 0; } };
  const writeBest = v => { try { localStorage.setItem(BEST, v); } catch (e) { /* 저장 불가 환경 */ } };
  const points = v => v.toLocaleString('ko-KR') + '점';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const s = Math.min(W / CFG.w, H / CFG.h);
    view = { s, x: (W - CFG.w * s) / 2, y: (H - CFG.h * s) * 0.6 };
  }

  /* ---------- 흐름 ---------- */
  function show(name) {
    ['notes', 'title', 'help', 'pause', 'result'].forEach(id => $(id).hidden = id !== name);
  }

  const music = () => Sound.startMusic(() => Math.min(1.5, 1 + (game.lv - 1) * 0.03) * (game.ball && game.ball.fat ? 1.25 : 1));

  function reset() {
    game = Logic.createGame();
    fx = []; parts = []; trail = []; banner = null; held = null;
    freeze = shake = 0; slow = false;
    Object.assign(aim, { angle: 0, power: 0.7, on: false });
    for (const k in keys) delete keys[k];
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
    if (mode !== 'play') return;
    mode = 'paused';
    Sound.stopMusic();
    show('pause');
    $('resume').focus();
  }

  function resume() {
    Sound.init();
    mode = 'play';
    freeze = 0.8; // 내려오던 중이면 다시 볼 틈
    popup('준비!', 240, 330, '#fff27a', 48, 0.8, true);
    show(null);
    music();
  }

  function finish() {
    mode = 'over';
    Sound.stopMusic();
    const best = readBest(), ended = game;
    if (ended.score > best) writeBest(ended.score);
    setTimeout(() => {
      if (mode !== 'over' || game !== ended) return;
      $('resultScore').textContent = points(ended.score);
      $('resultLv').textContent = `레벨 ${ended.lv} · 먹은 간식 ${ended.eaten} · 한 번에 최고 ${ended.bestEat}개`;
      $('resultBest').textContent = ended.score > best ? '✨ 최고 기록 ✨' : '최고 ' + points(best);
      picture($('resultArt'), ended.score > best ? 'joy' : 'cry');
      show('result');
      $('again').focus();
    }, 1500);
  }

  /* ---------- 이벤트 → 연출 ---------- */
  function popup(str, x, y, color, size = 28, life = 0.9, still = false) { fx.push({ str, x, y, color, size, life, still, t: 0 }); }

  function spray(x, y, n, colors, power, shape) {
    if (parts.length > 200) n = Math.ceil(n / 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.35 + Math.random()) * power;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.6, shape, r: 3 + Math.random() * 4,
        color: colors[i % colors.length], t: 0, life: 0.35 + Math.random() * 0.4 });
    }
  }

  function buzz(ms) {
    if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(ms);
  }

  function bump(id, cls) {
    const el = $(id);
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  }

  const CRUMB = { cheese: ['#ffd45c', '#ffe89a'], star: ['#ff9d3c', '#fff27a', '#fff'], cookie: ['#b9794a', '#5e3a2c'], jelly: ['#ff9ecb', '#fff'], pepper: ['#f5493d', '#ffd23c'] };
  function handle(e) {
    const live = mode === 'play';
    if (live) Sound.play(e);
    switch (e.type) {
      case 'level': banner = { str: '레벨 ' + e.lv, t: 0 }; aim.on = false; break;
      case 'shoot': trail = []; ham.sq = -0.25; ham.big = 1; spray(CFG.x, CFG.y, 7, ['#fff', '#f1e3d6'], 160); if (live) buzz(12); break;
      case 'eat':
        spray(e.x, e.y, e.kind === 'star' ? 12 : 6, CRUMB[e.kind], e.kind === 'star' ? 270 : 190, e.kind === 'star' ? 'star' : '');
        ham.sq = 0.2; ham.yum = 0.28;
        popup('+' + e.points, e.x, e.y - 10, e.kind === 'star' ? '#ffb27a' : '#fff', 17 + Math.min(16, e.n), 0.6);
        if (e.n === 4) popup('냠냠!', 240, 505, '#fff', 30, 0.7);
        if (e.n >= 10 && e.n % 5 === 0) popup(e.n + '개째!', 240, 505, '#fff27a', 34 + Math.min(16, e.n), 0.9);
        if (e.kind === 'star') { bump('lives', 'hit'); if (e.left === 1) popup('하나 남았다!', 240, 455, '#ffd1dc', 32, 1); }
        if (live) buzz(e.kind === 'star' ? 18 : 7);
        break;
      case 'bonk': wob[e.id] = 0.3; ham.sq = 0.24; spray(e.x, e.y, 3, CRUMB[e.kind], 120); break;
      case 'wall': ham.sq = 0.16; break;
      case 'fire': popup('앗 뜨거!', game.ball.x, game.ball.y - 40, '#ff9f7a', 34, 0.9); if (live) buzz([10, 20, 30]); break;
      case 'fat': freeze = 0.12; ham.big = 0; shake = 0.15; popup('빵빵!', 240, 505, '#ffd1dc', 64, 1, true); spray(e.x, e.y, 22, ['#fff27a', '#ffd1dc', '#fff'], 400, 'star'); if (live) buzz([20, 30, 40]); break;
      case 'again': popup('끄억!', e.x, e.y - 50, '#c9f2a5', 40, 0.9); spray(e.x, e.y + 26, 12, ['#fff', '#e2f7cf'], 260); break;
      case 'bed': ham.bed = 0.5; popup('푹신! 한 번 더!', e.x, 560, '#e2d8ff', 30, 1.1); spray(e.x, CFG.bed.y - 6, 12, ['#fff', '#e2d8ff'], 240, 'heart'); if (live) buzz(20); break;
      case 'miss': if (!e.n) popup('에구!', 240, 480, '#cfe6ff', 28, 0.7); break;
      case 'clear':
        spray(e.x, e.y, 34, ['#fff27a', '#ff8fa3', '#8fd6f0', '#fff'], 520, 'star');
        popup('다 먹었다!', 240, 280, '#fff27a', 50, 1.5, true);
        if (e.points) popup(`새총 ${e.shots}개 +${e.points}`, 240, 332, '#fff', 28, 1.5, true);
        if (live) buzz([20, 30, 20, 30, 40]);
        break;
      case 'over': popup('배고파…', 240, 300, '#cfe6ff', 44, 1.5, true); if (live) finish(); break;
    }
  }

  /* ---------- 장면 ---------- */
  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr * view.s);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    if (shake > 0) ctx.translate(Math.sin(time * 70) * shake * 14, 0);
    const l = -view.x / view.s - 12, t = -view.y / view.s - 6, b = game.ball, ready = game.phase === 'aim' && game.shots > 0;
    Draw.room(l, t, l + W / view.s + 24, t + H / view.s + 12, game.lv, CFG.top);

    // 날아온 자국
    trail.forEach((p, i) => { ctx.globalAlpha = i / trail.length * 0.4; Draw.dot(p[0], p[1], p[2] * (0.3 + i / trail.length * 0.5), p[3] ? '#ffb27a' : '#fff'); });
    ctx.globalAlpha = 1;

    const inQ = game.phase === 'enter' ? game.t : 9;
    game.items.forEach((o, i) => {
      const [x, y] = Logic.where(game, o), q = clamp((inQ - i * 0.012) / 0.25, 0, 1), pop = q < 1 ? q * (1.4 - q * 0.4) : 1;
      if (o.mouse) { if (q > 0) Draw.mouse(x, y + 4, Math.cos(game.clock * o.sp + o.ph) > 0 ? 1 : -1, time); return; }
      const w = wob[o.id] || 0, last = o.kind === 'star';
      Draw.snack(o.kind, x, y, o.r * 2, w ? Math.sin(time * 45) * w * 0.7 : last ? Math.sin(time * 4 + i) * 0.14 : 0, pop * (1 + (last ? Math.sin(time * 5 + i) * 0.05 : 0) + w * 0.4));
    });

    // 새총과 기다리는 햄스터들
    const pull = aim.on && ready ? 26 + aim.power * 34 : 0, hx = CFG.x - Math.sin(aim.angle) * pull, hy = CFG.y + Math.cos(aim.angle) * pull;
    if (aim.on && ready) {
      const dots = Logic.preview(game, aim.angle, aim.power, 0.75);
      for (let i = 6; i < dots.length; i += 7) { const k = i / dots.length; Draw.dot(dots[i][0], dots[i][1], 5.6 - k * 2, '#5b3a32'); Draw.dot(dots[i][0], dots[i][1], 3.8 - k * 1.6, '#fff'); }
    }
    for (let i = Math.min(9, game.shots - (ready ? 1 : 0)) - 1; i >= 0; i--) Draw.hamster(188 - i * 21, 584 - Math.abs(Math.sin(time * 5 + i)) * 3, 11, { mood: game.phase === 'clear' ? 'joy' : 'idle', t: time + i, look: 0.6 });
    Draw.fork(CFG.x, CFG.y);
    const snap = game.phase === 'fly' && game.t < 0.25 ? Math.sin(game.t * 60) * (0.25 - game.t) * 50 : 0, hold = ready ? [hx, hy + 8] : [CFG.x, CFG.y - 2 + snap];
    Draw.sling(CFG.x, CFG.y, hold); // 고무줄은 햄스터 뒤로 지나가서 얼굴을 가리지 않는다
    if (ready) Draw.hamster(hx, hy, CFG.r + 5, { mood: aim.on ? 'fly' : 'idle', t: time, rot: aim.on ? aim.angle * 0.5 : 0, look: Math.sin(aim.angle), sq: aim.on ? -aim.power * 0.14 : Math.sin(time * 4) * 0.03 });

    Draw.bed(Logic.bedX(game), CFG.bed.y, CFG.bed.w, ham.bed > 0.25 ? 0.6 : ham.bed);
    if (ham.bed > 0) Draw.hamster(Logic.bedX(game), CFG.bed.y - 16 - Math.sin(ham.bed * 6.28) * 12, 17, { mood: 'joy', t: time });
    if (b) {
      const r = b.fat ? b.r * (0.6 + 0.4 * Math.min(1, ham.big / 0.12) + Math.sin(clamp(ham.big / 0.35, 0, 1) * Math.PI) * 0.25) : b.r;
      Draw.hamster(b.x, b.y, r, { mood: game.phase === 'clear' ? 'joy' : b.fat ? 'fat' : ham.yum > 0 ? 'yum' : 'fly', t: time, rot: clamp(b.vx / 900, -0.5, 0.5), look: clamp(b.vx / 260, -1, 1), sq: ham.sq, hot: b.hot > 0 });
    }

    parts.forEach(p => {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      if (p.shape === 'heart') Draw.heart(p.x, p.y, p.r * 1.3, p.color, 1.5);
      else if (p.shape === 'star') Draw.star(p.x, p.y, p.r * 1.5, p.color, 1.5, p.t * 8);
      else Draw.oval(p.x, p.y, p.r, p.r * 0.85, p.color, 1.5, p.r);
    });
    fx.forEach(f => {
      const half = f.str.length * f.size * 0.42; // 화면 밖으로 잘리지 않게
      ctx.globalAlpha = clamp((f.life - f.t) * 5, 0, 1);
      Draw.text(f.str, clamp(f.x, half, Math.max(half, CFG.w - half)), Math.max(70, f.y) - (f.still ? 0 : f.t * 34), f.size * (1 + Math.max(0, 0.12 - f.t) * 4), f.color);
    });
    if (banner) {
      ctx.globalAlpha = clamp((1.3 - banner.t) * 3, 0, 1);
      Draw.text(banner.str, 240, 300, 54 * (1 + Math.max(0, 0.2 - banner.t) * 2), '#ffb27a');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function hud() {
    const { score, lv } = game, left = Logic.stars(game), L = Logic.levelAt(lv), all = L.stars + (L.mouse || 0);
    const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    if ($('score').textContent !== points(score)) { $('score').textContent = points(score); bump('score', 'bump'); }
    set('lv', 'Lv.' + lv);
    set('lives', '★ ' + left);
    $('goalBar').style.width = clamp((all - left) / all, 0, 1) * 100 + '%';
  }

  function animate(dt) {
    shake = Math.max(0, shake - dt);
    ham.sq *= Math.exp(-dt * 12); ham.yum = Math.max(0, ham.yum - dt); ham.big += dt; ham.bed = Math.max(0, ham.bed - dt);
    for (const k in wob) if ((wob[k] -= dt) <= 0) delete wob[k];
    parts = parts.filter(p => { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return (p.t += dt) < p.life; });
    fx = fx.filter(f => (f.t += dt) < f.life);
    if (banner && (banner.t += dt) > 1.3) banner = null;
    if (mode === 'play' && game.phase === 'aim') {
      const x = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), y = (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0);
      if (x || y) { aim.on = true; aim.angle = clamp(aim.angle + x * dt * 0.95, -CFG.angle, CFG.angle); aim.power = clamp(aim.power + y * dt * 0.7, 0, 1); }
    }
  }

  // 마지막 별치즈 가까이로 날아가면 시간이 느려진다
  function thrill() {
    const b = game.ball;
    if (!b || Logic.stars(game) !== 1) return false;
    const o = game.items.find(q => q.kind === 'star'), [x, y] = Logic.where(game, o), dx = x - b.x, dy = y - b.y;
    return Math.hypot(dx, dy) < 95 + b.r && dx * b.vx + dy * b.vy > 0;
  }

  let demoT = 0;
  function play(dt) {
    const demo = mode === 'title';
    if (demo) { // 타이틀 뒤에서 혼자 하기
      game.shots = Math.max(game.shots, 3);
      if (game.phase === 'aim' && (demoT += dt) > 0.8) { demoT = 0; Logic.shoot(game, Math.sin(time * 3.7) * 0.8, 0.75 + Math.sin(time * 2.1) * 0.2); }
    }
    slow = thrill();
    Logic.step(game, dt * (slow ? 0.3 : 1));
    const b = game.ball;
    if (b && game.phase === 'fly') { trail.push([b.x, b.y, b.r, b.hot > 0]); if (trail.length > 16) trail.shift(); } else trail.shift();
    game.events.splice(0).forEach(handle);
    if (!demo) hud();
  }

  function frame(now) {
    const dt = Math.min(1 / 30, (now - last) / 1000 || 0);
    last = now;
    if (mode !== 'paused') {
      time += dt;
      animate(dt);
      if (freeze > 0) freeze -= dt; else if (mode !== 'over') play(dt);
    }
    scene();
    requestAnimationFrame(frame);
  }

  /* ---------- 입력: 당겼다 놓기 · 방향키와 스페이스 ---------- */
  function fire() {
    if (mode !== 'play' || freeze > 0 || game.phase !== 'aim') return;
    if (Logic.shoot(game, aim.angle, aim.power)) aim.on = false;
  }
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0 || held) return;
    held = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 이미 뗀 손가락 */ }
  });
  canvas.addEventListener('pointermove', e => {
    if (!held || e.pointerId !== held.id || mode !== 'play') return;
    const x = (e.clientX - held.x) / view.s, y = (e.clientY - held.y) / view.s, d = Math.hypot(x, y);
    aim.on = d > 16 && y > -d * 0.3; // 위로 밀면 그만둔다
    if (!aim.on) return;
    aim.angle = clamp(Math.atan2(-x, Math.max(0.01, y)), -CFG.angle, CFG.angle);
    aim.power = clamp((d - 16) / PULL, 0, 1);
  });
  canvas.addEventListener('pointerup', e => {
    if (!held || e.pointerId !== held.id) return;
    held = null;
    if (aim.on) fire();
    aim.on = false;
  });
  canvas.addEventListener('pointercancel', () => { held = null; aim.on = false; });
  document.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
      return;
    }
    if (mode !== 'play') return;
    if (/^(Arrow|Key[WASD]$)/.test(e.code)) { e.preventDefault(); keys[e.code] = true; }
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) fire(); }
  });
  window.addEventListener('keyup', e => { delete keys[e.code]; });
  window.addEventListener('blur', () => { for (const k in keys) delete keys[k]; held = null; aim.on = false; });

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
  function picture(cv, mood) {
    sketch(cv, c => {
      c.scale(1.25, 1.25);
      Draw.snack('cheese', 48, 50, 44, -0.2); Draw.snack('star', 82, 112, 40, 0.2); Draw.snack('cookie', 272, 56, 44); Draw.snack('cheese', 240, 116, 40, 0.3); Draw.snack('star', 230, 30, 34, -0.2);
      Draw.hamster(158, 84, 50, { mood: mood === 'joy' ? 'fat' : 'cry', t: 0.3 });
    });
  }
  function help() {
    Sound.init();
    const PICS = {
      pull: () => { Draw.fork(56, 34); Draw.sling(56, 34, [42, 74]); Draw.hamster(42, 74, 20, { mood: 'fly', look: 0.5 }); },
      goal: () => { Draw.snack('star', 56, 56, 76); },
      big: () => { Draw.hamster(50, 58, 40, { mood: 'fat' }); Draw.snack('cookie', 96, 24, 30, 0.3); },
      bed: () => { Draw.bed(56, 82, 92); Draw.hamster(56, 54, 24, { mood: 'joy' }); },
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
    if (mode === 'paused') resume();
    else if (mode === 'over') { show('result'); $('again').focus(); }
    else start();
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
  reset();
  picture($('logo'), 'joy');
  requestAnimationFrame(frame);
})();
