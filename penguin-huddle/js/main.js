// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG, XY } = Logic;
  const BEST = 'penguin-huddle-best', SEEN = 'penguin-huddle-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], banner = null;
  let freeze = 0, shake = 0, wind = 0, dawn = 0;
  let held = null;            // 끄는 중인 펭귄 { pid, i, bird, x, y, moved }
  let cursor = -1, grab = -1; // 키보드로 고른 자리와 들고 있는 자리

  const readBest = () => { try { return +localStorage.getItem(BEST) || 0; } catch (e) { return 0; } };
  const writeBest = v => { try { localStorage.setItem(BEST, v); } catch (e) { /* 저장 불가 환경 */ } };
  const points = v => v.toLocaleString('ko-KR') + '점';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const s = Math.min(W / CFG.w, H / CFG.h);
    view = { s, x: (W - CFG.w * s) / 2, y: (H - CFG.h * s) * 0.5 };
  }

  /* ---------- 흐름 ---------- */
  function show(name) {
    ['notes', 'title', 'help', 'pause', 'result'].forEach(id => $(id).hidden = id !== name);
  }

  const music = () => Sound.startMusic(() => Math.min(1.5, 1 + (game.night - 1) * 0.035) * (game.gust > 0 ? 1.2 : 1));

  function reset() {
    game = Logic.createGame();
    fx = []; parts = []; held = null; cursor = grab = -1;
    freeze = shake = dawn = 0; wind = game.wind;
    banner = { str: '첫 번째 밤', t: 0 };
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
      $('resultLv').textContent = `${ended.night}번째 밤 · 구한 펭귄 ${ended.saves} · 최고 연속 ${ended.best}`;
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

  function handle(e) {
    const live = mode === 'play', [x, y] = e.at === undefined || e.at < 0 ? [240, 300] : XY[e.at];
    if (live) Sound.play(e);
    switch (e.type) {
      case 'swap': if (live) buzz(8); break;
      case 'save': popup((e.close ? '아슬아슬! ' : '') + '+' + e.points, x, y - 40, e.close ? '#ffb3d9' : '#fff27a', e.close ? 28 : 22, 0.8); if (e.combo > 2) popup('연속 ' + e.combo, 240, 100, '#fff', 26, 0.6, true); spray(x, y, e.close ? 14 : 7, ['#ff9aa5', '#fff27a', '#fff'], 230, e.close ? 'star' : ''); break;
      case 'freeze': freeze = 0.05; shake = 0.12; popup('꽁꽁!', x, y - 40, '#cfe6ff', 30, 0.9); spray(x, y, 14, ['#a9dcfb', '#fff'], 280); if (live) { bump('lives', 'hit'); buzz([30, 25, 40]); } break;
      case 'thaw': popup('녹았다!', x, y - 40, '#ffcf8a', 26, 0.9); spray(x, y, 14, ['#a9dcfb', '#fff', '#fff27a'], 300); break;
      case 'turn': if (e.gust) banner = { str: '눈보라!!', t: 0, bad: true }; break;
      case 'dawn': held = null; grab = -1; popup(e.clean ? '모두 무사해요!' : '아침이다!', 240, 196, e.clean ? '#ffb3d9' : '#fff27a', 42, 1.8, true); popup('+' + e.points, 240, 236, '#fff', 26, 1.8); if (e.born >= 0) popup('아기 펭귄!', XY[e.born][0], XY[e.born][1] - 42, '#ffcf8a', 20, 2); spray(240, 260, 26, ['#fff27a', '#ffd1dc', '#fff'], 420, 'star'); break;
      case 'night': banner = { str: e.night + '번째 밤', t: 0 }; break;
      case 'over': popup('너무 추워…', 240, 300, '#cfe6ff', 42, 1.5, true); if (live) finish(); break;
    }
  }

  /* ---------- 장면 ---------- */
  function place(i) { // 자리를 바꾸는 동안 미끄러져 간다
    const b = game.birds[i], k = Math.min(1, b.move / CFG.swap), u = 1 - (1 - k) * (1 - k); if (k >= 1 || b.from < 0) return [...XY[i], 0];
    return [XY[b.from][0] + (XY[i][0] - XY[b.from][0]) * u, XY[b.from][1] + (XY[i][1] - XY[b.from][1]) * u, Math.sin(k * Math.PI) * 12];
  }
  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr * view.s);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    if (shake > 0) ctx.translate(Math.sin(time * 70) * shake * 14, 0);
    const l = -view.x / view.s - 12, t = -view.y / view.s - 6, r = l + W / view.s + 24, b = t + H / view.s + 12, joy = game.phase === 'dawn', power = game.gust > 0 ? 1.8 : 1;
    Draw.ice(l, t, r, b, game.night, dawn, time);
    const from = held && held.moved ? held.i : grab, over = held && held.moved ? cellAt(held.x, held.y) : cursor;
    if (over >= 0) { ctx.globalAlpha = 0.75; Draw.dot(XY[over][0], XY[over][1] + 4, 36, '#fff27a'); ctx.globalAlpha = 1; }
    game.birds.map((p, i) => [p, i, place(i)]).sort((p, q) => p[2][1] - q[2][1]).forEach(([p, i, [x, y, up]]) => { if (i !== from) Draw.penguin(x, y, p, { t: time, lift: up, joy, hot: !joy && !p.ice && p.warm < 0.2, thaw: p.thaw / CFG.thaw }); });
    if (from >= 0) { const [x, y] = held && held.moved ? [held.x, held.y] : cursor >= 0 ? XY[cursor] : XY[from]; Draw.penguin(x, y - 8, game.birds[from], { t: time, lift: 10, thaw: game.birds[from].thaw / CFG.thaw }); }
    if (!joy) { Draw.snow(l, t, r, b, wind, power, time); Draw.cloud(wind, false, power, time); if (game.next !== null) Draw.cloud(game.next, true, 1, time); }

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
      Draw.text(banner.str, 240, 66, 40 * (1 + Math.max(0, 0.2 - banner.t) * 2), banner.bad ? '#ff9fa0' : '#ffb27a');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function hud() {
    const { score, night } = game, left = Math.max(0, CFG.lives - Logic.iced(game));
    const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    if ($('score').textContent !== points(score)) { $('score').textContent = points(score); bump('score', 'bump'); }
    set('lv', night + '밤');
    set('lives', '♥'.repeat(left) + '<i>' + '♥'.repeat(CFG.lives - left) + '</i>');
    $('goalBar').style.width = (game.phase === 'dawn' ? 1 : clamp(game.t / CFG.night, 0, 1)) * 100 + '%';
  }

  function animate(dt) {
    shake = Math.max(0, shake - dt); dawn = clamp(dawn + (game.phase === 'dawn' ? 1.6 : -1.6) * dt, 0, 1);
    const d = Math.atan2(Math.sin(game.wind - wind), Math.cos(game.wind - wind)); wind += d * Math.min(1, dt * 7);
    parts = parts.filter(p => { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return (p.t += dt) < p.life; });
    fx = fx.filter(f => (f.t += dt) < f.life);
    if (banner && (banner.t += dt) > 1.3) banner = null;
  }

  // 타이틀 뒤에서 혼자 하기
  let demoT = 0;
  function demo(dt) {
    if (game.over || game.night > 3) { reset(); return; }
    if ((demoT += dt) < 0.8 || game.phase !== 'night') return; demoT = 0;
    let cold = -1, hot = -1; game.birds.forEach((b, i) => { if (Logic.cozy(i, game.wind)) { if (!b.ice && (hot < 0 || b.warm > game.birds[hot].warm)) hot = i; } else if (b.warm < 0.6 && (cold < 0 || b.warm < game.birds[cold].warm)) cold = i; });
    if (cold >= 0 && hot >= 0) Logic.swap(game, cold, hot);
  }
  function play(dt) {
    if (mode === 'title') demo(dt);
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

  /* ---------- 입력: 끌어다 바꾸기 · 방향키와 스페이스 ---------- */
  function cellAt(x, y) { let best = -1, d = 48; XY.forEach(([a, b], i) => { const q = Math.hypot(a - x, b - y); if (q < d) { d = q; best = i; } }); return best; }
  const pos = e => [(e.clientX - view.x) / view.s, (e.clientY - view.y) / view.s];
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0 || held || mode !== 'play' || freeze > 0.2) return;
    const [x, y] = pos(e), i = cellAt(x, y);
    cursor = -1;
    if (i < 0) { grab = -1; return; }
    if (grab >= 0) { if (grab !== i) Logic.swap(game, grab, i); grab = -1; return; } // 톡톡 두 번 눌러 바꿔도 된다
    held = { pid: e.pointerId, i, bird: game.birds[i], x, y, x0: x, y0: y, moved: false };
    Sound.play({ type: 'pick' });
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 이미 뗀 손가락 */ }
  });
  canvas.addEventListener('pointermove', e => { if (!held || e.pointerId !== held.pid) return; [held.x, held.y] = pos(e); if (Math.hypot(held.x - held.x0, held.y - held.y0) > 12) held.moved = true; });
  canvas.addEventListener('pointerup', e => {
    if (!held || e.pointerId !== held.pid) return;
    const h = held; held = null;
    if (mode !== 'play' || game.birds[h.i] !== h.bird) return;
    if (!h.moved) { grab = h.i; return; }
    const to = cellAt(h.x, h.y); if (to >= 0 && to !== h.i) Logic.swap(game, h.i, to);
  });
  canvas.addEventListener('pointercancel', () => { held = null; });
  document.addEventListener('contextmenu', e => e.preventDefault());
  const KEY = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
      return;
    }
    if (mode !== 'play') return;
    if (KEY[e.code]) {
      e.preventDefault();
      if (cursor < 0) { cursor = grab >= 0 ? grab : 9; return; }
      const [dx, dy] = KEY[e.code], [x, y] = XY[cursor]; let best = -1, d = 1e9; // 그쪽으로 가장 가까운 자리
      XY.forEach(([a, b], i) => { const f = (a - x) * dx + (b - y) * dy, s = Math.abs((a - x) * dy) + Math.abs((b - y) * dx); if (f > 20 && s < 45 && f + s < d) { d = f + s; best = i; } });
      if (best >= 0) cursor = best;
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      if (cursor < 0) cursor = 9;
      if (grab >= 0) { if (grab !== cursor) Logic.swap(game, grab, cursor); grab = -1; } else { grab = cursor; Sound.play({ type: 'pick' }); }
    }
  });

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
      [[118, 58], [202, 58], [160, 52], [80, 104], [240, 104], [132, 110], [188, 110]].forEach(([x, y], i) => Draw.penguin(x, y, { id: i, warm: joy ? 0.9 : 0.25, baby: i === 2, ice: !joy && i % 3 === 0 }, { t: 0.2, joy: joy && i % 2 === 0 }));
    });
  }
  function help() {
    Sound.init();
    const mini = (x, y, s, fn) => { const c = Draw.now(); c.save(); c.translate(x, y); c.scale(s, s); fn(); c.restore(); };
    const PICS = {
      wind: () => { mini(28, 50, 0.72, () => { const c = Draw.now(); c.translate(-32, -334); Draw.cloud(Math.PI, false, 1, 0); }); Draw.penguin(82, 56, { id: 1, warm: 0.2 }); },
      swap: () => { mini(30, 58, 0.8, () => Draw.penguin(0, 0, { id: 1, warm: 0.2 })); mini(84, 58, 0.8, () => Draw.penguin(0, 0, { id: 2, warm: 0.9 })); Draw.stroke([[36, 14], [78, 14], [70, 6], [78, 14], [70, 22]], 4.5); },
      next: () => mini(56, 66, 1, () => { Draw.now().translate(-32, -334); Draw.cloud(Math.PI, true, 1, 0); }),
      ice: () => Draw.penguin(56, 52, { id: 1, warm: 0, ice: true }, { thaw: 0.6 }),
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
