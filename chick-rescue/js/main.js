// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic;
  const BEST = 'chick-rescue-best', SEEN = 'chick-rescue-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], banner = null;
  let freeze = 0, flash = 0, shake = 0, hop = 0, run = 0, runSpeed = 0, cheer = 0, ouch = 0;
  const dip = { y: 0, v: 0, at: 0 }; // 이불의 출렁임 (용수철)

  const keys = { left: false, right: false };
  let drag = 0, mouse = null, finger = null;

  const readBest = () => { try { return +localStorage.getItem(BEST) || 0; } catch (e) { return 0; } };
  const writeBest = v => { try { localStorage.setItem(BEST, v); } catch (e) { /* 저장 불가 환경 */ } };
  const points = v => v.toLocaleString('ko-KR') + '점';

  // 480 × 640 놀이판을 화면에 맞춘다. 어느 기기에서나 난이도가 같다
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const s = Math.min(W / CFG.w, H / CFG.h);
    view = { s, x: (W - CFG.w * s) / 2, y: (H - CFG.h * s) * 0.6 };
    Draw.clear();
  }

  /* ---------- 흐름 ---------- */
  function show(name) {
    ['notes', 'title', 'help', 'pause', 'result'].forEach(id => $(id).hidden = id !== name);
  }

  function release() { keys.left = keys.right = false; drag = 0; mouse = null; finger = null; }

  const music = () => Sound.startMusic(() => (game.lives === 1 ? 1.2 : 1) * Math.min(1.35, 1 + (game.lv - 1) * 0.04));

  function reset() {
    game = Logic.createGame();
    release();
    fx = []; parts = []; banner = null;
    freeze = flash = shake = hop = cheer = ouch = 0;
    Object.assign(dip, { y: 0, v: 0, at: 0 });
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
    freeze = 0.8; // 공중의 병아리를 다시 볼 틈
    popup('준비!', CFG.w / 2, 300, '#fff27a', 48, 0.8);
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
      $('resultLv').textContent = `레벨 ${ended.lv} · 구한 병아리 ${ended.rescued}마리`;
      $('resultBest').textContent = ended.score > best ? '✨ 최고 기록 ✨' : '최고 ' + points(best);
      picture($('resultArt'), ended.score > best ? 'joy' : 'sulk');
      show('result');
      $('again').focus();
    }, 1500);
  }

  /* ---------- 이벤트 → 연출 ---------- */
  function popup(str, x, y, color, size = 28, life = 0.9) {
    const half = str.length * size * 0.36; // 글자가 화면 밖으로 잘리지 않게
    fx.push({ str, x: Math.max(half, Math.min(CFG.w - half, x)), y, color, size, life, t: 0 });
  }

  function spray(x, y, n, colors, power, shape) {
    if (parts.length > 200) n = Math.ceil(n / 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.35 + Math.random()) * power;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.6, shape, r: 3 + Math.random() * 4,
        color: colors[i % colors.length], t: 0, life: 0.35 + Math.random() * 0.35 });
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
    const live = mode === 'play';
    if (live) Sound.play(e);
    switch (e.type) {
      case 'jump':
        spray(e.x, e.y + 14, 4, ['#fff'], 90);
        break;
      case 'bounce': {
        const heavy = e.kind === 'heavy' ? 1.6 : e.kind === 'fluff' ? 0.6 : 1;
        dip.v = (e.perfect ? 520 : 330) * heavy;
        dip.at = e.x - game.blanket.x;
        spray(e.x, e.y + 14, e.perfect ? 12 : 5, e.perfect ? ['#fff27a', '#ff8fa3', '#fff'] : ['#fff'], e.perfect ? 230 : 120, e.perfect ? 'star' : '');
        if (e.perfect) {
          popup(e.combo > 1 ? '뿅! ×' + e.combo : '뿅!', e.x, e.y - 34, e.combo >= 5 ? '#ffb27a' : '#fff27a', 25 + e.combo * 1.1);
          cheer = 0.35;
          if (live) buzz(12 + e.combo * 3);
        } else popup('+' + e.points, e.x, e.y - 30, '#fff', 20, 0.6);
        break;
      }
      case 'rescue':
        hop = 1;
        spray(e.x, e.y, 18, ['#ff8fa3', '#fff27a', '#fff'], 250, 'heart');
        popup('구출! +' + e.points, e.x - 20, e.y - 46, '#c9f2b8', 26);
        if (live) buzz(30);
        break;
      case 'star':
        spray(e.x, e.y, 18, ['#fff27a', '#fff'], 280, 'star');
        popup('반짝! +' + e.points, e.x, e.y - 26, '#fff27a', 28);
        if (live) buzz(20);
        break;
      case 'miss':
        ouch = 0.8; freeze = 0.09;
        spray(e.x, e.y, 10, ['#efd9ae', '#fff'], 150);
        popup('힝…', e.x, e.y - 50, '#bfe0f5', 30, 1.1);
        if (live) { bump('lives', 'hit'); buzz([40, 30, 40]); }
        break;
      case 'boom':
        ouch = 1; freeze = 0.12; flash = 0.35; shake = 0.25;
        dip.v = 700; dip.at = e.x - game.blanket.x;
        spray(e.x, e.y, 30, ['#665a7a', '#ff8a4d', '#ffe066'], 380);
        popup('펑!', e.x, e.y - 50, '#ff8a4d', 54, 1);
        if (live) { bump('lives', 'hit'); buzz(140); }
        break;
      case 'fizz':
        spray(e.x, e.y, 9, ['#cfc6d8', '#fff'], 110);
        popup('피식', e.x, e.y - 34, '#fff', 20, 0.7);
        break;
      case 'level':
        banner = { lv: e.lv, t: 0 };
        break;
      case 'over':
        if (live) finish();
        break;
    }
  }

  /* ---------- 장면 ---------- */
  function drawFlyer(c) {
    if (c.kind === 'bomb') { Draw.bomb(c.x, c.y, time); return; }
    if (c.state === 'miss') {
      const walk = c.y >= CFG.groundY - 1;
      Draw.chick(c.x, c.y - 24, { kind: c.kind, mood: walk ? 'sulk' : 'squish', run: walk ? time * 14 : null, sy: walk ? 1 : 0.8 });
      return;
    }
    // 막 튕겼을 때 납작했다가 길쭉해진다
    const t = game.time - c.t0, k = c.bounces ? Math.max(0, 1 - t / 0.32) : 0, q = -Math.cos(Math.min(1, t / 0.32) * Math.PI * 1.5) * k * 0.4;
    const up = t < c.air * 0.45, lift = c.kind === 'heavy' ? 8 : 0;
    const spin = c.perfect && t < 0.75 ? (1 - Math.pow(1 - t / 0.75, 2)) * Math.PI * 2 : 0;
    Draw.chick(c.x, c.y - lift, { kind: c.kind, mood: c.bounces && up ? 'joy' : 'fall', sx: 1 - q, sy: 1 + q,
      rot: spin || Math.max(-0.3, Math.min(0.3, c.vx * 0.0012)), flap: Math.sin(time * (c.kind === 'fluff' ? 18 : 34) + c.id) });
  }

  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr);
    Draw.background(W, H, view);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    if (shake > 0) ctx.translate(Math.sin(time * 70) * shake * 14, 0);

    // 집에서 나는 연기와 불꽃
    for (let i = 0; i < 4; i++) {
      const k = (time * 0.22 + i / 4) % 1;
      ctx.globalAlpha = (1 - k) * 0.55;
      Draw.oval(-6 + Math.sin(k * 6 + i) * 12, 24 - k * 110, 10 + k * 20, 9 + k * 17, '#fffdf8', 0);
    }
    ctx.globalAlpha = 1;
    [[8, 32, 0.8], [30, 38, 0.55], [-30, 32, 0.65], [-92, 34, 0.7]].forEach(([x, y, s]) => Draw.flame(x, y, s, time));

    Draw.nest(CFG.nest.x, CFG.nest.y, game.rescued, hop);
    if (mode !== 'over') Logic.flying(game).forEach(c => Draw.shadow(c.landX, CFG.groundY + 6, Math.max(0, c.landAt - game.time), c.kind === 'bomb'));
    if (game.star) Draw.bonus(game.star.x, game.star.y, time, CFG.star.life - game.star.t);
    game.chicks.filter(c => c.state === 'miss').forEach(drawFlyer);
    Draw.blanket(game.blanket.x, CFG.blanketY + 18, Logic.level(game).half, { dip: dip.y, dipAt: dip.at, perfect: CFG.perfect,
      run, t: time, mood: mode === 'over' || ouch > 0 ? 'squish' : cheer > 0 ? 'joy' : 'idle' });
    if (game.ready > 0) { // 창문에서 뛸 준비
      const x = CFG.ledge.x - 4, wob = Math.sin(time * 36) * 1.5;
      if (game.kind === 'bomb') Draw.bomb(x + wob, CFG.ledge.y, time);
      else Draw.chick(x + wob, CFG.ledge.y - (game.kind === 'heavy' ? 8 : 2), { kind: game.kind || 'normal', mood: 'fall', sx: 1.08, sy: 0.92, flap: Math.sin(time * 30) });
    }
    game.chicks.filter(c => c.state === 'air').sort((a, b) => b.landAt - a.landAt).forEach(drawFlyer);

    parts.forEach(p => {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      if (p.shape === 'heart') Draw.heart(p.x, p.y, p.r * 1.2, p.color, 1.5);
      else if (p.shape === 'star') Draw.star(p.x, p.y, p.r * 1.5, p.color, 1.5, p.t * 8);
      else Draw.oval(p.x, p.y, p.r, p.r * 0.85, p.color, 1.5, p.r);
    });
    fx.forEach(f => {
      ctx.globalAlpha = Math.max(0, Math.min(1, (f.life - f.t) * 4));
      Draw.text(f.str, f.x, f.y - f.t * 38, f.size * (1 + Math.max(0, 0.12 - f.t) * 4), f.color);
    });
    if (banner) {
      ctx.globalAlpha = Math.max(0, Math.min(1, (1.5 - banner.t) * 3));
      Draw.text('레벨 ' + banner.lv + '!', CFG.w / 2, 210, 46 * (1 + Math.max(0, 0.2 - banner.t) * 2), '#fff27a');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (flash > 0) { ctx.fillStyle = `rgba(255,236,200,${flash})`; ctx.fillRect(0, 0, W, H); }
  }

  function hud() {
    const { score, lv, rescued, lives } = game;
    const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    if ($('score').textContent !== points(score)) { $('score').textContent = points(score); bump('score', 'bump'); }
    set('lv', 'Lv.' + lv);
    set('lives', '♥'.repeat(lives) + '<i>' + '♥'.repeat(CFG.lives - lives) + '</i>');
    const from = Logic.levelAt(lv).at, to = Logic.levelAt(lv + 1).at;
    $('goalBar').style.width = (rescued - from) / (to - from) * 100 + '%';
  }

  function animate(dt) {
    dip.v += (-dip.y * 420 - dip.v * 15) * dt;
    dip.y = Math.max(-10, Math.min(26, dip.y + dip.v * dt));
    run += runSpeed * dt;
    hop = Math.max(0, hop - dt); flash = Math.max(0, flash - dt * 1.6); shake = Math.max(0, shake - dt);
    cheer = Math.max(0, cheer - dt); ouch = Math.max(0, ouch - dt);
    parts = parts.filter(p => {
      p.vy += 700 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      return (p.t += dt) < p.life;
    });
    fx = fx.filter(f => (f.t += dt) < f.life);
    if (banner && (banner.t += dt) > 1.5) banner = null;
  }

  function play(dt) {
    const before = game.blanket.x;
    const demo = mode === 'title';
    let input = { move: keys.right - keys.left, drag, to: mouse };
    if (demo) {
      const reach = CFG.keySpeed * dt * 0.8;
      input = { drag: Math.max(-reach, Math.min(reach, Logic.auto(game, 0.1) - before)) };
    }
    drag = 0; mouse = null;
    Logic.step(game, dt, input);
    const v = Math.abs(game.blanket.x - before) / (dt || 1);
    runSpeed = v > 20 ? Math.min(34, 12 + v * 0.03) : 0;
    game.events.splice(0).forEach(e => {
      if (e.type === 'bounce') { const c = game.chicks.find(c => c.id === e.id); if (c) c.perfect = e.perfect; }
      handle(e);
    });
    if (demo && game.over) reset();
    else if (!demo) hud();
  }

  // 끝난 뒤에는 남은 친구들이 날개를 퍼덕이며 천천히 내려온다
  function settle(dt) {
    runSpeed = 0;
    game.chicks.forEach(c => { c.y = Math.min(CFG.groundY - (c.state === 'miss' ? 0 : 24), c.y + (c.state === 'miss' ? 400 : 150) * dt); });
  }

  function frame(now) {
    const dt = Math.min(1 / 30, (now - last) / 1000 || 0);
    last = now;
    if (mode !== 'paused') {
      time += dt;
      animate(dt);
      if (freeze > 0) freeze -= dt;
      else if (mode === 'over') settle(dt);
      else play(dt);
    }
    scene();
    requestAnimationFrame(frame);
  }

  /* ---------- 입력: 끌기 · 마우스 · 방향키 ---------- */
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (mode === 'play' && e.pointerType !== 'mouse' && !finger) finger = { id: e.pointerId, x: e.clientX };
  });
  // 손가락은 끈 만큼만 움직이고(이불을 가리지 않는다), 마우스는 그대로 따라간다
  window.addEventListener('pointermove', e => {
    if (mode !== 'play') return;
    if (e.pointerType === 'mouse') mouse = (e.clientX - view.x) / view.s;
    else if (finger && finger.id === e.pointerId) { drag += (e.clientX - finger.x) / view.s; finger.x = e.clientX; }
  });
  ['pointerup', 'pointercancel'].forEach(type => window.addEventListener(type, e => { if (finger && finger.id === e.pointerId) finger = null; }));
  document.addEventListener('contextmenu', e => e.preventDefault());

  const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
    } else if (KEYS[e.code] && mode === 'play') {
      e.preventDefault();
      keys[KEYS[e.code]] = true;
    }
  });
  window.addEventListener('keyup', e => { if (KEYS[e.code]) keys[KEYS[e.code]] = false; });

  /* ---------- 타이틀·설명 그림: 게임에서 쓰는 그림 그대로 ---------- */
  function sketch(cv, fn) {
    const c = cv.getContext('2d');
    c.clearRect(0, 0, cv.width, cv.height);
    Draw.begin(c, 0.1);
    c.save();
    fn(c);
    c.restore();
    Draw.begin(ctx, time, dpr);
  }
  function picture(cv, mood) {
    sketch(cv, c => {
      c.scale(1.45, 1.45);
      Draw.blanket(138, 100, 62, { dip: 5, mood });
      Draw.chick(138, mood === 'sulk' ? 74 : 44, { mood, size: 1.25, flap: mood === 'sulk' ? -0.4 : 0.8 });
      if (mood !== 'sulk') {
        Draw.chick(58, 40, { kind: 'fluff', mood, flap: 0.8, rot: -0.2 });
        Draw.chick(220, 40, { kind: 'heavy', mood, flap: 0.8, rot: 0.2, size: 0.85 });
      }
    });
  }
  function help() {
    Sound.init();
    const PICS = {
      move: () => {
        Draw.blanket(56, 60, 25);
        Draw.stroke([[16, 26], [6, 34], [16, 42]], 5); Draw.stroke([[96, 26], [106, 34], [96, 42]], 5);
        Draw.stroke([[8, 34], [104, 34]], 5);
      },
      mid: () => { Draw.blanket(56, 84, 32, { dip: 8, mood: 'joy' }); Draw.chick(56, 36, { mood: 'joy', flap: 0.8 }); },
      nest: () => { Draw.nest(56, 62, 3, 0); Draw.heart(56, 18, 9, '#ff8fa3'); },
      star: () => { Draw.bonus(74, 38, 0, 9); Draw.chick(34, 78, { mood: 'joy', flap: 0.8, rot: 0.3 }); },
      bomb: c => { c.translate(54, 62); c.scale(1.5, 1.5); Draw.bomb(0, 0, 0); },
    };
    document.querySelectorAll('#help canvas').forEach(cv => sketch(cv, PICS[cv.dataset.pic]));
    // 게임 중이면 하던 판으로, 끝난 뒤면 결과로 돌아간다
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
  picture($('logo'), 'joy');
  requestAnimationFrame(frame);
})();
