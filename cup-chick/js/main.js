// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic, CY = 440, EY = 246, BELL = [240, 580];
  const BEST = 'cup-chick-best', SEEN = 'cup-chick-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], banner = null;
  let freeze = 0, shake = 0, bellT = 0;
  let held = null;      // 미는 중인 손가락
  let lifts = {};       // 컵마다 들린 정도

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

  const music = () => Sound.startMusic(() => Math.min(1.5, 1 + (game.lv - 1) * 0.035) * (game.phase === 'play' && game.left < 3 ? 1.2 : 1));

  const cupX = i => 240 + (i - (game.cups.length - 1) / 2) * (game.cups.length > 4 ? 92 : 104);
  const catX = i => 240 + (i - (game.cats.length - 1) / 2) * 150;
  function reset() {
    game = Logic.createGame();
    fx = []; parts = []; banner = null; held = null; lifts = {};
    freeze = shake = bellT = 0;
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
      $('resultLv').textContent = `레벨 ${ended.lv} · 속인 고양이 ${ended.fooled} · 최고 연속 ${ended.best}`;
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
    const live = mode === 'play', x = e.cat === undefined ? 240 : catX(e.cat);
    if (live) Sound.play(e);
    switch (e.type) {
      case 'swap': if (live) buzz(8); break;
      case 'fool': popup('속았다!', x, EY - 74, '#fff27a', 28, 0.8); spray(x, EY, 8, ['#fff27a', '#fff'], 220, 'star'); if (live) buzz([10, 20, 14]); break;
      case 'seen': popup('봤다냥!', x, EY - 74, '#ff9fa0', 28, 0.8); popup('-' + CFG.seen + '초', 412, 402, '#ff9fa0', 20, 0.7); if (live) buzz(30); break;
      case 'refind': popup('다시 보인다냥', x, EY - 74, '#ffcf8a', 24, 0.8); break;
      case 'start': banner = { str: '섞어라!', t: 0 }; break;
      case 'ring': bellT = 0.4; popup('골라 봐!', 240, 520, '#fff', 34, 0.8, true); break;
      case 'empty': freeze = 0.05; spray(cupX(e.at), CY, 14, ['#fff', '#cfe6ff'], 280); popup('어라?!', x, EY - 74, '#cfe6ff', 32, 1); break;
      case 'found': freeze = 0.08; shake = 0.2; spray(cupX(e.at), CY, 18, ['#ffe05e', '#fff'], 320); popup('찾았다냥!', x, EY - 74, '#ff9fa0', 34, 1.2); if (live) buzz([40, 30, 60]); break;
      case 'win': popup(e.clean ? '감쪽같다!!' : '성공!', 240, 340, e.clean ? '#ffb3d9' : '#fff27a', e.clean ? 48 : 42, 1, true); popup('+' + e.points, 240, 384, '#fff', 28, 1); spray(240, 360, 26, ['#fff27a', '#ffd1dc', '#fff'], 420, 'star'); break;
      case 'lose': if (live) bump('lives', 'hit'); break;
      case 'heal': popup('♥ 회복!', 240, 520, '#ff9fb0', 32, 1); if (live) bump('lives', 'bump'); break;
      case 'deal': held = null; lifts = {}; banner = { str: e.up ? '레벨 ' + e.lv : '다시 해 보자!', t: 0 }; break;
      case 'over': popup('들켜 버렸다…', 240, 340, '#cfe6ff', 40, 1.5, true); if (live) finish(); break;
    }
  }

  /* ---------- 장면 ---------- */
  // 바꾸는 중에는 두 컵이 서로 돌아 지나간다
  function cupAt(i) {
    const m = game.move; if (!m || (i !== m.a && i !== m.b)) return [cupX(i), CY, 1];
    const u = Math.min(1, m.t / CFG.swap), k = u * u * (3 - 2 * u), from = i === m.a ? m.b : m.a, s = i === m.b ? 1 : -1;
    return [cupX(from) + (cupX(i) - cupX(from)) * k, CY + Math.sin(k * Math.PI) * 26 * s, 1 + Math.sin(k * Math.PI) * 0.08 * s];
  }
  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr * view.s);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    if (shake > 0) ctx.translate(Math.sin(time * 70) * shake * 14, 0);
    const l = -view.x / view.s - 12, t = -view.y / view.s - 6, r = l + W / view.s + 24, picking = game.phase === 'pick', m = game.move;
    const eyesOn = i => { const c = game.cats[i]; if (m && m.saw[i] && (c.at === m.a || c.at === m.b)) return cupAt(c.at === m.a ? m.b : m.a); return [cupX(c.at), CY]; }; // 보고 있으면 움직이는 컵을 따라 본다
    ctx.save(); ctx.beginPath(); ctx.rect(l, t, r - l, 340 - t); ctx.clip();
    Draw.room(l, t, r, t + H / view.s + 12, game.lv);
    ctx.restore();
    const cats = front => game.cats.forEach((c, i) => {
      const reach = picking && i === game.turn && game.t > 0.25, u = reach ? Math.min(1, (game.t - 0.25) / 0.35) : 0, look = eyesOn(i), x = catX(i);
      if (front) { if (reach) { const p = [x + (look[0] - x) * u, EY + 90 + (CY - 62 - EY - 90) * u]; Draw.stroke([[x, 336], p], 32); Draw.stroke([[x, 336], p], 24, { cheese: '#ffd08a', sleepy: '#d9d2de', sharp: '#6f6677' }[c.kind]); Draw.oval(p[0], p[1], 18, 15, { cheese: '#ffd08a', sleepy: '#d9d2de', sharp: '#6f6677' }[c.kind], 4, 3); } return; }
      const lid = picking || game.phase === 'after' ? 0 : c.eye === 'droop' ? Math.min(0.75, (1 - c.t / CFG.droop) * 0.9) : 0;
      Draw.cat(c.kind, x, EY, { eye: picking || game.phase === 'after' ? 'open' : c.eye, k: lid, look, mood: c.result, t: time });
    });
    cats(false);
    ctx.save(); ctx.beginPath(); ctx.rect(l, 336, r - l, H / view.s + 400); ctx.clip();
    Draw.room(l, t, r, t + H / view.s + 12, game.lv);
    ctx.restore();
    if (game.phase === 'play' || game.phase === 'intro') game.cats.forEach((c, i) => { // 고양이가 병아리가 있다고 믿는 컵
      const to = eyesOn(i), bad = m ? m.had[i] : Logic.caught(game, c), off = (i - (game.cats.length - 1) / 2) * 16;
      ctx.globalAlpha = Logic.sees(c) ? 1 : 0.4; Draw.gaze(catX(i), 348, to[0] + off, to[1] - 52, bad, time); ctx.globalAlpha = 1;
    });
    game.cups.map((c, i) => [c, i, cupAt(i)]).sort((a, b) => a[2][1] - b[2][1]).forEach(([c, i, [x, y, w]]) => Draw.cup(x, y, c, { w: game.cups.length > 4 ? w * 0.94 : w, open: lifts[c.id] || 0, t: time + i, mood: game.phase === 'after' && game.won ? 'joy' : '', sel: held && held.id === c.id }));
    cats(true);

    // 남은 시간과 종
    const p = game.phase === 'intro' ? 1 : clamp(game.left / game.total, 0, 1), hot = game.phase === 'play' && game.left < 3, bx = 90 + (hot ? Math.sin(time * 40) * 2 : 0);
    Draw.roundBox(bx, 512, 300, 18, 9, '#fff', 4); if (p > 0.04) Draw.roundBox(bx, 512, 300 * p, 18, 9, hot ? '#ff8a7a' : '#ffd95a', 4);
    const safe = game.phase === 'play' && !m && game.cats.every(c => !Logic.caught(game, c));
    if (safe) { ctx.globalAlpha = 0.45 + Math.sin(time * 9) * 0.25; Draw.dot(BELL[0], BELL[1], 58, '#fff27a', 48); ctx.globalAlpha = 1; }
    ctx.save(); ctx.translate(BELL[0], BELL[1]); ctx.rotate(Math.sin(bellT * 50) * bellT * 0.4 + (safe ? Math.sin(time * 14) * 0.05 : 0)); Draw.bell(0, 0, bellT > 0.25 ? 5 : 0, game.phase === 'play'); ctx.restore();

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
      ctx.globalAlpha = clamp((1 - banner.t) * 3, 0, 1);
      Draw.text(banner.str, 240, 120, 44 * (1 + Math.max(0, 0.2 - banner.t) * 2), '#ffb27a');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function hud() {
    const { score, lv, lives, streak } = game;
    const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    if ($('score').textContent !== points(score)) { $('score').textContent = points(score); bump('score', 'bump'); }
    set('lv', 'Lv.' + lv);
    set('lives', '♥'.repeat(lives) + '<i>' + '♥'.repeat(CFG.lives - lives) + '</i>');
    $('goalBar').style.width = (streak % CFG.healEvery) / CFG.healEvery * 100 + '%';
  }

  function animate(dt) {
    shake = Math.max(0, shake - dt); bellT = Math.max(0, bellT - dt);
    game.cups.forEach((c, i) => { const up = (game.phase === 'after' && c.chick) || game.cats.some(q => q.result && q.at === i) || (game.phase === 'intro' && c.chick && game.t < CFG.intro - 0.35); lifts[c.id] = clamp((lifts[c.id] || 0) + (up ? 7 : -7) * dt, 0, 1); });
    parts = parts.filter(p => { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return (p.t += dt) < p.life; });
    fx = fx.filter(f => (f.t += dt) < f.life);
    if (banner && (banner.t += dt) > 1) banner = null;
  }

  // 타이틀 뒤에서 혼자 하기
  function demo() {
    if (game.over || game.lv > 8) { reset(); return; }
    if (game.phase !== 'play' || game.move) return;
    const i = game.cups.findIndex(c => c.chick), eye = game.cats.filter(c => Logic.caught(game, c));
    if (!eye.length) { if (game.t > 1.5) Logic.ring(game); } else if (eye.some(c => c.eye === 'shut' && c.t > 0.3)) Logic.swap(game, i, i > 0 && !game.cats.some(c => c.at === i - 1) ? -1 : i < game.cups.length - 1 ? 1 : -1);
  }
  function play(dt) {
    if (mode === 'title') demo();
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

  /* ---------- 입력: 컵 밀기 · 종 누르기 · 방향키와 스페이스 ---------- */
  const pos = e => [(e.clientX - view.x) / view.s, (e.clientY - view.y) / view.s];
  function ring() { if (!Logic.ring(game) && game.phase === 'play') Sound.play({ type: 'nope' }); }
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0 || held || mode !== 'play') return;
    const [x, y] = pos(e);
    if (y > 532) { if (Math.abs(x - BELL[0]) < 80) ring(); return; }
    if (y < 340) return;
    let best = 0; game.cups.forEach((c, i) => { if (Math.abs(cupX(i) - x) < Math.abs(cupX(best) - x)) best = i; });
    held = { pid: e.pointerId, id: game.cups[best].id, x };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 이미 뗀 손가락 */ }
  });
  canvas.addEventListener('pointermove', e => {
    if (!held || e.pointerId !== held.pid || mode !== 'play') return;
    const d = pos(e)[0] - held.x, i = game.cups.findIndex(c => c.id === held.id);
    if (Math.abs(d) < 26 || i < 0 || game.move) return; // 계속 밀고 가면 여러 칸도 간다
    if (Logic.swap(game, i, Math.sign(d))) held.x += Math.sign(d) * Math.abs(cupX(1) - cupX(0));
  });
  const drop = e => { if (held && e.pointerId === held.pid) held = null; };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);
  document.addEventListener('contextmenu', e => e.preventDefault());
  const KEY = { ArrowLeft: [0, -1], ArrowRight: [0, 1], KeyA: [1, -1], KeyD: [1, 1] };
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
      return;
    }
    if (mode !== 'play') return;
    if (KEY[e.code]) {
      e.preventDefault();
      if (e.repeat) return;
      const [n, d] = KEY[e.code], at = game.cups.map((c, i) => (c.chick ? c.id * 100 + i : -1)).filter(v => v >= 0).sort((a, b) => a - b).map(v => v % 100); // 번호는 판이 끝날 때까지 바뀌지 않는다
      Logic.swap(game, at[Math.min(n, at.length - 1)], d);
    } else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) ring(); }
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
      c.save(); c.translate(160, 58); c.scale(0.82, 0.82); Draw.cat('cheese', 0, 0, { look: [0, 100], mood: joy ? 'empty' : 'found' }); c.restore();
      c.save(); c.scale(0.8, 0.8); [66, 200, 334].forEach((x, i) => Draw.cup(x, 146, { id: i, chick: i === 2 }, { open: i === 2 && !joy ? 0.5 : 0 })); c.restore();
      if (joy) Draw.chick(296, 44, 0.8, { mood: 'joy' });
    });
  }
  function help() {
    Sound.init();
    const mini = (x, y, s, fn) => { const c = Draw.now(); c.save(); c.translate(x, y); c.scale(s, s); fn(); c.restore(); };
    const PICS = {
      swap: () => { mini(34, 62, 0.62, () => Draw.cup(0, 0, { id: 0, chick: true })); mini(84, 62, 0.62, () => Draw.cup(0, 0, { id: 1 })); Draw.stroke([[36, 14], [80, 14], [70, 6], [80, 14], [70, 22]], 5); },
      shut: () => mini(56, 56, 0.8, () => Draw.cat('cheese', 0, 0, { eye: 'shut', t: 0.4 })),
      bell: () => mini(56, 58, 1.2, () => Draw.bell(0, 0, 0, true)),
      found: () => { mini(56, 40, 0.62, () => Draw.cat('sharp', 0, 0, { mood: 'found' })); Draw.chick(56, 90, 0.75); },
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
