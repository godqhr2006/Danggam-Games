// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic, GY = 440, RY = 408;
  const BEST = 'tug-tug-best', SEEN = 'tug-tug-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], banner = null;
  let freeze = 0, shake = 0, sag = 0, leanMe = 0, leanFoe = 0, ropeX = 0;
  let finger = null, spaceDown = false; // 누르고 있는 손가락과 키

  const readBest = () => { try { return +localStorage.getItem(BEST) || 0; } catch (e) { return 0; } };
  const writeBest = v => { try { localStorage.setItem(BEST, v); } catch (e) { /* 저장 불가 환경 */ } };
  const points = v => v.toLocaleString('ko-KR') + '점';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const s = Math.min(W / CFG.w, H / CFG.h);
    view = { s, x: (W - CFG.w * s) / 2, y: (H - CFG.h * s) * 0.55 };
  }

  /* ---------- 흐름 ---------- */
  function show(name) {
    ['notes', 'title', 'help', 'pause', 'result'].forEach(id => $(id).hidden = id !== name);
  }

  const music = () => Sound.startMusic(() => Math.min(1.5, 1 + (game.lv - 1) * 0.035) * (Math.abs(game.rope) > 0.6 ? 1.15 : 1));

  function reset() {
    game = Logic.createGame();
    fx = []; parts = []; banner = null; finger = null; spaceDown = false;
    freeze = shake = sag = leanMe = leanFoe = ropeX = 0;
    hello();
  }
  const hello = () => { banner = { str: Logic.TEAMS[game.kind].name, t: 0, boss: game.kind === 'bear' }; };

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
      $('resultLv').textContent = `이긴 팀 ${ended.beaten} · 꽈당 ${ended.trips}번 · 최고 연속 ${ended.best}`;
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

  const foeX = i => 336 - ropeX * 78 + i * (game.kind === 'badger' ? 66 : 50), meX = i => 150 - ropeX * 72 - i * 42;
  function handle(e) {
    const live = mode === 'play', fxx = foeX(game.kind === 'bear' ? 0 : 0.5);
    if (live) Sound.play(e);
    switch (e.type) {
      case 'go': popup('시작!', 240, 300, '#fff27a', 42, 0.6, true); break;
      case 'breath': popup('흐읍…', fxx, 318, '#cfe6ff', 24, 0.5); break;
      case 'fake': popup('안 속지?', fxx, 318, '#ffcf8a', 24, 0.7); break;
      case 'heave': popup('영차!!', fxx, 310, '#ff9fa0', 34, 0.6); spray(fxx + 20, GY, 8, ['#e6d3b0', '#fff'], 200); break;
      case 'trip':
        fx = []; freeze = e.perfect ? 0.09 : 0.06; shake = e.perfect ? 0.16 : 0.1;
        popup(e.perfect ? '완벽한 밀당!' : '꽈당!', 240, 210, e.perfect ? '#ffb3d9' : '#fff27a', e.perfect ? 48 : 42, 0.9, true);
        popup('+' + e.points + (e.combo > 1 ? '  연속 ' + e.combo : ''), 240, 250, '#fff', 22, 0.9);
        popup('지금이야, 당겨!', 240, 556, '#fff27a', 24, 0.9); spray(fxx + 20, GY - 10, e.perfect ? 26 : 16, ['#fff27a', '#fff', '#ffd1dc'], 340, 'star');
        if (live) buzz(e.perfect ? [15, 25, 25] : 18); break;
      case 'dragged': shake = 0.15; popup(e.held ? '끌려간다!' : '빨랐어!', meX(1), 330, '#ff9fa0', 26, 0.7); spray(meX(0), GY, 10, ['#e6d3b0', '#fff'], 220); if (live) buzz(35); break;
      case 'pant': popup('헉헉…', meX(1), 330, '#cfe6ff', 26, 0.8); break;
      case 'win': shake = 0.2; popup(e.clean ? '완벽한 승리!' : '이겼다!', 240, 200, e.clean ? '#ffb3d9' : '#fff27a', 46, 1.3, true); popup('+' + e.points, 240, 242, '#fff', 28, 1.3); spray(240, GY - 10, 34, ['#8a5f3f', '#a5764f'], 460); spray(140, GY - 60, 16, ['#fff27a', '#ffd1dc'], 380, 'star'); if (live) buzz([20, 30, 40]); break;
      case 'lose': shake = 0.2; popup('풍덩…', 240, 200, '#cfe6ff', 44, 1.2, true); spray(240, GY - 10, 34, ['#8a5f3f', '#a5764f'], 460); if (live) { bump('lives', 'hit'); buzz([40, 30, 60]); } break;
      case 'heal': popup('♥ 회복!', 120, 310, '#ff9fb0', 28, 1); if (live) bump('lives', 'bump'); break;
      case 'meet': hello(); break;
      case 'over': if (live) finish(); break;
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
    const l = -view.x / view.s - 14, t = -view.y / view.s - 6, T = Logic.TEAMS[game.kind], on = game.phase === 'play', win = game.phase === 'win', lose = game.phase === 'lose' || game.over;
    Draw.field(l, t, l + W / view.s + 28, t + H / view.s + 12, game.lv, time);
    const foe = on ? game.foe : 'hold', puff = foe === 'breath' ? Math.min(1, 1 - game.ft / (T.breath * Logic.speedAt(game.lv)) + 0.1) : 0;
    const off = game.phase === 'intro' ? Math.max(0, 1 - game.t / 0.6) * 300 : 0, dip = i => clamp((game.t - i * 0.12) * 5, 0, 1); // 진 쪽은 앞에서부터 빠진다
    if (!(win || lose)) Draw.rope(meX(2) - 6, foeX(T.n - 1) + 8 + off, RY, sag, clamp(240 - ropeX * 78, 170, 310), time);
    else Draw.rope(win ? meX(2) - 6 : 175, win ? 305 : foeX(T.n - 1) + 8, RY + 6, 14, 240, time);
    for (let i = T.n - 1; i >= 0; i--) {
      const k = win ? dip(i) : 0, x = foeX(i) + off + (win ? k * (232 + i * 32 - foeX(i)) : 0), y = GY + (T.n === 3 ? (i % 2) * 7 : 0);
      Draw.animal(game.kind, x, y, { dir: -1, lean: leanFoe, puff: puff * (1 + Math.sin(time * 50) * 0.05), hop: lose ? Math.abs(Math.sin(time * 8 + i)) * 20 : foe === 'heave' ? Math.abs(Math.sin(time * 30)) * 3 : 0, mud: k, down: on && foe === 'fall', t: time });
      if (on && foe === 'rest') Draw.dot(x + 14, y - 46 - Math.sin(time * 8 + i) * 4, 4, '#8fd3fa', 6);
    }
    ['rabbit', 'squirrel', 'frog'].forEach((n, i) => {
      const k = lose ? dip(i) : 0, x = meX(i) - off * 0.4 + (lose ? k * (248 - i * 32 - meX(i)) : 0), y = GY + (i % 2) * 7;
      Draw.animal(n, x, y, { lean: -leanMe, hop: win ? Math.abs(Math.sin(time * 8 + i)) * 24 : 0, mud: k, t: time, puff: game.pant ? Math.sin(time * 16) * 0.3 : 0 });
      if (game.pant && on) Draw.dot(x - 14, y - 48 - Math.sin(time * 9 + i) * 4, 4, '#8fd3fa', 6);
    });
    if (puff > 0) { // 숨이 다 차는 순간이 영차
      const x = foeX((T.n - 1) / 2); ctx.beginPath(); ctx.arc(x, GY - 34, 40 + (1 - puff) * 70, 0, 7); ctx.lineWidth = 5; ctx.strokeStyle = puff > 0.75 ? '#ff6b57' : 'rgba(255,255,255,.9)'; ctx.stroke();
    }

    if (mode !== 'title') {
      const p = game.power, hot = game.pant || p < 0.25, x = 100 + (hot ? Math.sin(time * 40) * 2 : 0);
      Draw.roundBox(x, 500, 280, 20, 10, '#fff', 4); if (p > 0.05) Draw.roundBox(x, 500, 280 * p, 20, 10, game.pant ? '#c9bfb9' : hot ? '#ff8a7a' : '#8fd07a', 4);
      const q = game.held ? 5 : 0; Draw.roundBox(150, 562 + 6, 180, 56, 22, '#5b3a32', 4); Draw.roundBox(150, 562 + q, 180, 56, 22, game.held ? '#fff27a' : '#ffd1dc', 4);
      ctx.font = '900 22px "Jua","Malgun Gothic",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#5b3a32'; ctx.fillText(game.held ? '당기는 중!' : '꾹 당기기', 240, 591 + q);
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
      ctx.globalAlpha = clamp((1.4 - banner.t) * 3, 0, 1);
      Draw.text(banner.str, 240, 150, (banner.boss ? 54 : 44) * (1 + Math.max(0, 0.2 - banner.t) * 2), banner.boss ? '#ff9fa0' : '#ffb27a');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function hud() {
    const { score, lv, lives } = game;
    const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    if ($('score').textContent !== points(score)) { $('score').textContent = points(score); bump('score', 'bump'); }
    set('lv', 'Lv.' + lv);
    set('lives', '♥'.repeat(lives) + '<i>' + '♥'.repeat(CFG.lives - lives) + '</i>');
    $('goalBar').style.width = (game.rope + 1) * 50 + '%';
  }

  function animate(dt) {
    shake = Math.max(0, shake - dt);
    const on = game.phase === 'play', to = (v, w, k) => v + (w - v) * Math.min(1, dt * k);
    sag = to(sag, on && (!game.held || game.foe === 'fall') ? (game.foe === 'fall' && !game.held ? 26 : 9) : 0, 14);
    leanMe = to(leanMe, on && game.held ? (game.pant ? 0.1 : 0.32) : 0.04, 14);
    leanFoe = to(leanFoe, !on ? 0.05 : { hold: 0.2, breath: 0.02, heave: 0.5, rest: 0.05, fall: 0 }[game.foe], 16);
    ropeX = to(ropeX, game.rope, 12);
    parts = parts.filter(p => { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return (p.t += dt) < p.life; });
    fx = fx.filter(f => (f.t += dt) < f.life);
    if (banner && (banner.t += dt) > 1.4) banner = null;
  }

  // 타이틀 뒤에서 혼자 하기
  function demo() {
    if (game.over || game.lv > 5) { reset(); return; }
    Logic.hold(game, !(game.foe === 'heave' || (game.foe === 'breath' && !game.fake && game.ft < 0.04)) && !(game.foe === 'rest' && game.power < 0.3));
  }
  function play(dt) {
    if (mode === 'title') demo(); else Logic.hold(game, finger !== null || spaceDown);
    Logic.step(game, dt);
    game.events.splice(0).forEach(handle);
    if (mode !== 'title') hud();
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

  /* ---------- 입력: 누르고 있기 · 스페이스 ---------- */
  // 놓는 순간이 중요해서 다음 프레임을 기다리지 않고 바로 알린다
  const grip = () => { if (mode === 'play' && freeze <= 0) Logic.hold(game, finger !== null || spaceDown); };
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0 || mode !== 'play') return;
    finger = e.pointerId; grip();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 이미 뗀 손가락 */ }
  });
  const drop = e => { if (e.pointerId === finger) { finger = null; grip(); } };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);
  window.addEventListener('blur', () => { finger = null; spaceDown = false; });
  document.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
      return;
    }
    if (mode !== 'play' || (e.code !== 'Space' && e.code !== 'ArrowLeft')) return;
    e.preventDefault();
    spaceDown = true; grip();
  });
  window.addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'ArrowLeft') { spaceDown = false; grip(); } });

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
      const joy = mood === 'joy';
      Draw.oval(160, 134, 50, 14, '#8a5f3f', 3.6, 1);
      Draw.rope(20, 296, 100, joy ? 12 : 0, joy ? 146 : 176, 0);
      ['squirrel', 'rabbit'].forEach((n, i) => Draw.animal(n, 44 + i * 52, 134, { lean: joy ? -0.25 : 0.2, mud: joy ? 0 : 0.8 }));
      [0, 1].forEach(i => Draw.animal('raccoon', 226 + i * 52, 134, { dir: -1, lean: 0.25, down: joy && i === 0, t: 0.4 }));
    });
  }
  function help() {
    Sound.init();
    const PICS = {
      pull: () => { Draw.stroke([[30, 74], [110, 74]], 11); Draw.stroke([[30, 74], [110, 74]], 5, '#e8c48a'); Draw.animal('rabbit', 46, 100, { lean: -0.3 }); },
      breath: () => { Draw.animal('raccoon', 56, 92, { dir: -1, puff: 1 }); const c = Draw.now(); c.beginPath(); c.arc(56, 62, 46, 0, 7); c.lineWidth = 4; c.strokeStyle = '#ff6b57'; c.stroke(); },
      trip: () => Draw.animal('raccoon', 56, 98, { dir: -1, down: true, t: 0.4 }),
      mud: () => { Draw.oval(56, 88, 48, 16, '#8a5f3f', 3.4, 1); Draw.animal('raccoon', 56, 84, { dir: -1, mud: 1 }); },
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
