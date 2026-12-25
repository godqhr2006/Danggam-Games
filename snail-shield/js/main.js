// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic, CX = CFG.cx, CY = CFG.cy;
  const BEST = 'snail-shield-best', SEEN = 'snail-shield-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], banner = null;
  let freeze = 0, shake = 0, punch = 0, cheer = 0, held = false;
  const keys = { l: false, r: false };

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

  const music = () => Sound.startMusic(() => Math.min(1.5, 1 + (game.lv - 1) * 0.035) * (game.fever > 0 ? 1.2 : game.lives === 1 ? 1.1 : 1));

  function reset() {
    game = Logic.createGame();
    fx = []; parts = []; banner = null;
    freeze = shake = punch = cheer = 0;
    keys.l = keys.r = held = false;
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
    freeze = 0.8; // 날아오던 중이면 다시 볼 틈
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
      $('resultLv').textContent = `레벨 ${ended.lv} · 쫓아낸 수 ${ended.sent} · 최고 연속 ${ended.bestCombo}`;
      $('resultBest').textContent = ended.score > best ? '✨ 최고 기록 ✨' : '최고 ' + points(best);
      picture($('resultArt'), ended.score > best ? 'joy' : 'ouch');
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

  const NAME = { food: '#ff6b70', heart: '#ff8fa3', acorn: '#e0a35c', banana: '#ffdd4a', clod: '#b98a62', cone: '#b06f43' };
  function handle(e) {
    const live = mode === 'play';
    if (live) Sound.play(e);
    switch (e.type) {
      case 'level': banner = { str: e.boss ? '너구리 대장!' : '레벨 ' + e.lv, t: 0 }; break;
      case 'pop': { const [x, y] = Logic.at(e.a, Logic.reach(e.a)); spray(x, y + 14, 6, ['#8cc56c', '#c4e8a0'], 130); break; }
      case 'block':
        punch = 0.16;
        spray(e.x, e.y, e.perfect ? 11 : 5, e.perfect ? ['#fff27a', '#fff'] : ['#cdefff', '#fff'], e.perfect ? 260 : 150, e.perfect ? 'star' : '');
        if (e.perfect) { freeze = 0.045; if (game.fever <= 0) popup('챙!', e.x, e.y - 26, '#fff27a', 24, 0.5); }
        if (live) buzz(e.perfect ? 24 : 12);
        break;
      case 'knock':
        cheer = 0.5;
        spray(e.x, e.y, e.last ? 13 : 7, ['#fff27a', '#ffb27a', '#fff'], 250, 'star');
        popup('+' + e.points, e.x, e.y - 40, '#fff', 20 + Math.min(14, e.points / 14), 0.75);
        if (e.chained) popup('두 번째도!', e.x, e.y - 66, '#ffb27a', 25, 0.8);
        else if (e.combo % 5 === 0) popup(e.combo + '연속!', e.x, e.y - 66, '#fff27a', 24 + Math.min(12, e.combo / 3), 0.9);
        if (e.kind === 'boss') { freeze = e.last ? 0.16 : 0.07; shake = 0.15; if (e.last) { spray(e.x, e.y, 30, ['#fff27a', '#ff8fa3', '#fff'], 420, 'star'); popup('항복이다!', e.x, e.y - 70, '#ffd1dc', 38, 1.3); } }
        if (live) buzz(e.last ? 26 : 16);
        break;
      case 'clash': spray(e.x, e.y, 8, ['#fff', '#e0a35c'], 200); popup('+' + e.points, e.x, e.y - 14, '#cdefff', 18, 0.55); break;
      case 'eat': cheer = 0.7; spray(CX, CY - 10, 10, ['#ff6b70', '#fff', '#79c05b'], 190); popup('냠! +' + e.points, CX, CY - 44, '#ffd1dc', 25); if (live) buzz(16); break;
      case 'spill': spray(e.x, e.y, 11, ['#ff6b70', '#ffb0b3'], 190); popup('아까워…', e.x, e.y - 26, '#ff9fa0', 22); break;
      case 'heal': cheer = 1; spray(CX, CY - 10, 14, ['#ff8fa3', '#ffd1dc'], 230, 'heart'); popup('♥ 하트 하나 더!', CX, CY - 50, '#ff9fb0', 28, 1.2); break;
      case 'hurt':
        shake = 0.2; freeze = 0.08;
        spray(CX, CY, 12, ['#ff9fb8', '#fff'], 260);
        popup('아야!', CX, CY - 50, '#ff9fa0', 36);
        if (live) { bump('lives', 'hit'); buzz([50, 40, 50]); }
        break;
      case 'fever': popup('빙글빙글 타임!', CX, 200, '#fff27a', 40, 1.4, true); spray(CX, CY, 26, ['#fff27a', '#ff8fa3', '#7ecbf0'], 380, 'star'); break;
      case 'clear': cheer = 1.4; if (e.clean) { popup('하나도 안 맞았다!', CX, 220, '#ffd1dc', 34, 1.1, true); popup('+' + e.points, CX, 262, '#fff27a', 30, 1.1, true); } else popup('다 쫓았다!', CX, 230, '#ffd1dc', 36, 1.1, true); break;
      case 'over': if (live) finish(); break;
    }
  }

  /* ---------- 장면 ---------- */
  const HELD = { squirrel: 'acorn', monkey: 'banana', mole: 'clod', pot: 'acorn', boss: 'cone' };
  function drawFoe(f) {
    const [x, y] = Logic.place(f), look = Math.cos(f.a) > 0 ? -1 : 1;
    if (f.state === 'gone') { // 별을 보며 날아간다
      const k = f.t / CFG.gone, u = x + Math.cos(f.a) * k * 150, v = y + Math.sin(f.a) * k * 90 - Math.sin(k * Math.PI) * 60;
      ctx.save(); ctx.globalAlpha = 1 - k * k; ctx.translate(u, v); ctx.rotate(k * 7); Draw.face(0, 0, f.kind, { mood: 'dizzy', size: 0.62 * (1 - k * 0.4), t: time }); ctx.restore();
      ctx.globalAlpha = 1 - k; Draw.bush(x, y, time, game.lv, f.kind === 'mole'); ctx.globalAlpha = 1;
      return;
    }
    const up = f.state === 'pop' ? 1 - Math.pow(1 - clamp(f.t / CFG.pop, 0, 1), 3) : f.state === 'down' ? 1 - clamp(f.t / 0.15, 0, 1) : 1, wind = f.state === 'wind' ? clamp(f.t / f.wind, 0, 1) : 0;
    const ready = f.state === 'wind';
    Draw.foe(x, y, f.kind, { up, wind, t: time + f.id, look, item: ready ? HELD[f.kind] : null, pot: f.kind === 'pot' && f.hp > 1, mood: f.hurt > 0 ? 'dizzy' : ready ? 'wow' : f.threw && f.t < 0.6 ? 'joy' : 'idle', shake: f.hurt > 0 ? Math.sin(f.hurt * 60) * 4 : 0 });
    Draw.bush(x, y, time, game.lv, f.kind === 'mole');
    if (f.kind === 'boss') { // 남은 힘
      Draw.roundBox(x - 40, y + 40, 80, 13, 6, '#fffdf8', 3);
      if (f.hp > 0) { ctx.fillStyle = '#ff7a70'; ctx.fillRect(x - 36, y + 43.5, 72 * f.hp / f.max, 6); }
    }
    if (ready && f.t < 0.32) Draw.text('!', x + (f.kind === 'boss' ? 46 : 32), y - 30, 30, '#ff7a70');
  }

  function drawBall(b) {
    if (b.out) {
      const n = b.perfect ? 5 : 3;
      for (let i = n; i > 0; i--) { ctx.globalAlpha = 0.14 * (n + 1 - i); Draw.dot(b.x - b.vx * i * 13, b.y - b.vy * i * 13, 11 - i, b.perfect ? '#fff27a' : '#fff'); }
      ctx.globalAlpha = 1;
      Draw.item(b.kind, b.x, b.y, { rot: b.spin * 3, size: b.perfect ? 1.15 : 1 });
      return;
    }
    const [x, y] = Logic.at(b.a, b.r), treat = b.kind === 'food' || b.kind === 'heart';
    if (treat) { ctx.globalAlpha = 0.5; Draw.dot(x, y, 24 + Math.sin(time * 8) * 2, '#fff'); ctx.globalAlpha = 1; }
    if (b.kind === 'banana' || (b.kind === 'cone' && b.from !== b.to)) { // 휘어서 어디로 올지
      const [u, v] = Logic.at(b.to, CFG.shield.r + 24);
      ctx.globalAlpha = 0.75; Draw.star(u, v, 7 + Math.sin(time * 16) * 1.5, NAME[b.kind], 2.2, time * 4); ctx.globalAlpha = 1;
    }
    Draw.item(b.kind, x, y, { rot: b.spin, size: treat ? 1.12 : 1.05 });
  }

  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    if (shake > 0) ctx.translate(Math.sin(time * 70) * shake * 14, 0);
    const l = -view.x / view.s - 6, t = -view.y / view.s - 6;
    Draw.garden(l, t, l + W / view.s + 12, t + H / view.s + 12, game.lv, CX, CY, time);
    game.foes.slice().sort((a, b) => Math.sin(a.a) - Math.sin(b.a)).forEach(drawFoe);
    const hurt = game.hurt > 0, bang = punch / 0.16;
    Draw.snail(CX - Math.cos(game.a) * bang * 4, CY - Math.sin(game.a) * bang * 4, { mood: hurt || game.over ? 'ouch' : cheer > 0 || game.fever > 0 ? 'joy' : 'idle', look: game.a, t: time, size: 1.02, tilt: hurt ? Math.sin(time * 40) * 0.15 : 0 });
    if (!(game.fever > 0 && game.fever < 1.2 && Math.sin(time * 26) > 0.3)) Draw.shield(CX, CY, game.a, Logic.half(game), CFG.shield.r, { bang, fever: game.fever > 0 ? 1 : 0, t: time });
    else Draw.shield(CX, CY, game.a, CFG.shield.half, CFG.shield.r, { bang, t: time });
    game.balls.forEach(drawBall);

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
      Draw.text(banner.str, CX, 210, 50 * (1 + Math.max(0, 0.2 - banner.t) * 2), '#ffb27a');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function hud() {
    const { score, lv, lives } = game, L = Logic.levelAt(lv), boss = game.foes.find(f => f.kind === 'boss');
    const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    if ($('score').textContent !== points(score)) { $('score').textContent = points(score); bump('score', 'bump'); }
    set('lv', 'Lv.' + lv);
    set('lives', '♥'.repeat(lives) + '<i>' + '♥'.repeat(CFG.lives - lives) + '</i>');
    const total = L.n + (L.boss || 0), rest = game.left + (L.boss ? (game.bossLeft ? L.boss : boss ? boss.hp : 0) : 0) + game.foes.filter(f => f.kind !== 'boss' && Logic.alive(f)).length;
    $('goalBar').style.width = clamp(1 - rest / total, 0, 1) * 100 + '%';
  }

  function animate(dt) {
    shake = Math.max(0, shake - dt); punch = Math.max(0, punch - dt); cheer = Math.max(0, cheer - dt);
    parts = parts.filter(p => { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return (p.t += dt) < p.life; });
    fx = fx.filter(f => (f.t += dt) < f.life);
    if (banner && (banner.t += dt) > 1.3) banner = null;
  }

  function play(dt) {
    const demo = mode === 'title';
    if (demo) { // 타이틀 뒤에서 혼자 하기
      const b = Logic.threat(game);
      if (b && b.land - game.time < 0.4) game.aim = b.to;
      game.lives = CFG.lives;
    } else game.turn = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
    Logic.step(game, dt);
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

  /* ---------- 입력: 방패를 둘 쪽 누르기·끌기 · 방향키 ---------- */
  function point(e) {
    if (mode !== 'play') return;
    const x = (e.clientX - view.x) / view.s - CX, y = (e.clientY - view.y) / view.s - CY;
    if (Math.hypot(x, y) > 14) game.aim = Math.atan2(y, x); // 달팽이 위에서는 방향이 튀지 않게
  }
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0) return;
    held = e.pointerId;
    point(e);
  });
  // 마우스는 누르지 않아도 따라가고, 손가락은 마지막에 댄 것만 따라간다
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.pointerId === held) point(e); });
  document.addEventListener('contextmenu', e => e.preventDefault());
  const LEFT = ['ArrowLeft', 'ArrowUp', 'KeyA'], RIGHT = ['ArrowRight', 'ArrowDown', 'KeyD'];
  window.addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
    } else if (LEFT.includes(e.code)) keys.l = true; else if (RIGHT.includes(e.code)) keys.r = true;
    else return;
    if (mode === 'play') e.preventDefault();
  });
  window.addEventListener('keyup', e => { if (LEFT.includes(e.code)) keys.l = false; if (RIGHT.includes(e.code)) keys.r = false; });
  window.addEventListener('blur', () => { keys.l = keys.r = false; });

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
      Draw.shield(150, 96, -0.75, 0.62, 58, { bang: mood === 'joy' ? 0.4 : 0 });
      Draw.snail(150, 98, { mood, look: -0.75, size: 1.15 });
      Draw.face(44, 54, 'squirrel', { mood: mood === 'joy' ? 'dizzy' : 'joy', size: 0.75 }); Draw.face(276, 108, 'monkey', { mood: mood === 'joy' ? 'dizzy' : 'joy', size: 0.75 });
      Draw.item('acorn', 226, 30, { rot: 0.7, size: 1.2 }); Draw.item('banana', 92, 24, { rot: 0.4, size: 1.1 });
    });
  }
  function help() {
    Sound.init();
    const PICS = {
      turn: c => { c.scale(0.8, 0.8); Draw.shield(62, 66, 0.2, 0.62, 48); Draw.snail(62, 68, { look: 0 }); Draw.stroke([[70, 6], [100, 10], [122, 30]], 4); Draw.poly([[128, 38], [112, 32], [126, 22]], '#ffb52e', 3); },
      back: () => { Draw.face(80, 32, 'squirrel', { mood: 'dizzy', size: 0.55 }); Draw.shield(16, 96, -0.8, 0.5, 34); Draw.stroke([[48, 64], [62, 50]], 5, '#ffd23c'); Draw.item('acorn', 60, 54, { rot: 0.8, size: 0.8 }); },
      eat: () => { Draw.snail(44, 72, { mood: 'joy', look: 0, size: 1.15 }); Draw.item('food', 92, 34, { size: 1.2 }); },
      pals: () => { Draw.foe(30, 40, 'mole', { size: 0.5 }); Draw.bush(30, 40, 0, 1, true); Draw.foe(80, 82, 'pot', { size: 0.5, pot: true }); },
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
