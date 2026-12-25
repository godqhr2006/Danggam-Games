// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic, TOP = 168, END = 486, DOOR = [74, 406], DY = 380;
  const BEST = 'ghost-post-best', SEEN = 'ghost-post-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], flies = [], banner = null;
  let freeze = 0, shake = 0, roll = 0, held = null, nudge = 0;
  const gate = [{ open: 0, mood: 0, bad: 0 }, { open: 0, mood: 0, bad: 0 }]; // 문이 열린 정도와 유령 표정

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

  const music = () => Sound.startMusic(() => Math.min(1.5, 1 + (game.lv - 1) * 0.035) * (game.helpers > 0 ? 1.2 : game.lives === 1 ? 1.1 : 1));

  function reset() {
    game = Logic.createGame();
    fx = []; parts = []; flies = []; banner = null; held = null;
    freeze = shake = roll = nudge = 0;
    gate.forEach(d => { d.open = d.mood = d.bad = 0; });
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
      $('resultLv').textContent = `레벨 ${ended.lv} · 보낸 택배 ${ended.sent} · 최고 연속 ${ended.bestCombo}`;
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

  const beltY = p => TOP + p * (END - TOP);
  const SIDE = { left: 0, right: 1 };

  function handle(e) {
    const live = mode === 'play';
    if (live) Sound.play(e);
    switch (e.type) {
      case 'level': banner = { str: '레벨 ' + e.lv, t: 0 }; break;
      case 'send': {
        const y = beltY(e.p.p), i = SIDE[e.side], tx = i === undefined ? 240 : DOOR[i], ty = i === undefined ? END + 76 : DY + 20;
        flies.push({ p: e.p, x: 240, y, tx, ty, t: 0, ghost: e.helper });
        if (i !== undefined) { gate[i].open = 0.35; gate[i].mood = 0.5; }
        spray(tx, ty, e.both ? 14 : 6, e.both ? ['#fff27a', '#ff8fa3', '#fff'] : ['#fff', Draw.COLOR[e.p.color]], 210, e.both ? 'star' : '');
        popup('+' + e.points, tx, ty - 62, e.fast || e.both ? '#fff27a' : '#fff', 20 + Math.min(12, e.points / 9), 0.6);
        if (e.both) popup('어디든 좋아!', 240, 300, '#ffd1dc', 26, 0.8);
        else if (!e.helper && e.combo % 10 === 0) popup(e.combo + '연속!', 240, 300, '#fff27a', 30 + Math.min(12, e.combo / 5), 0.9);
        if (live) buzz(10);
        break;
      }
      case 'wrong': {
        const i = SIDE[e.side], y = beltY(e.p.p), tx = i === undefined ? 240 : DOOR[i];
        flies.push({ p: e.p, x: 240, y, tx, ty: i === undefined ? END + 60 : DY, t: 0, bad: true });
        if (i !== undefined) gate[i].bad = 0.9;
        e.right.forEach(s => { if (SIDE[s] !== undefined) gate[SIDE[s]].hint = 1.1; });
        shake = 0.18; freeze = 0.08;
        popup('아니야!', tx, i === undefined ? END + 10 : DY - 40, '#ff9fa0', 32, 0.9);
        if (live) { bump('lives', 'hit'); buzz([50, 40, 50]); }
        break;
      }
      case 'drop':
        flies.push({ p: e.p, x: 240, y: END, tx: 240, ty: END + 150, t: 0, fall: true });
        shake = 0.18; popup('놓쳤다!', 240, END - 20, '#ff9fa0', 34, 0.9);
        if (live) { bump('lives', 'hit'); buzz([50, 40, 50]); }
        break;
      case 'swap': popup('문이 바뀐다!', 240, 280, '#fff27a', 36, 0.9, true); if (live) buzz([15, 30, 15]); break;
      case 'peek': spray(240, beltY(e.p.p), 6, ['#fff', '#e0cdf2'], 150); break;
      case 'help': popup('유령들 출동!', 240, 270, '#ffd1dc', 42, 1.2, true); spray(240, 330, 24, ['#fff27a', '#ff8fa3', '#fff'], 380, 'star'); break;
      case 'clear': gate.forEach(d => { d.mood = 1.4; }); if (e.clean) { popup('배달 끝! 완벽해!', 240, 290, '#ffd1dc', 36, 1, true); popup('+' + e.points, 240, 334, '#fff27a', 30, 1, true); } else popup('배달 끝!', 240, 300, '#ffd1dc', 40, 1, true); break;
      case 'over': if (live) finish(); break;
    }
  }

  /* ---------- 장면 ---------- */
  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    if (shake > 0) ctx.translate(Math.sin(time * 70) * shake * 14, 0);
    const l = -view.x / view.s - 12, t = -view.y / view.s - 6;
    Draw.room(l, t, l + W / view.s + 24, t + H / view.s + 12, game.lv, time);
    Draw.belt(TOP, END, roll, !!Logic.levelAt(game.lv).none);

    // 문: 바뀌는 동안에는 서로의 자리에서 날아온다
    const k = game.turned / CFG.swap, e = k * k * (3 - 2 * k), show = game.phase === 'show';
    const big = show ? clamp(game.t / 0.25, 0, 1) * (1 - clamp((game.t - (game.first ? CFG.showFirst : CFG.show) + 0.35) / 0.35, 0, 1)) : 0;
    [0, 1].forEach(i => {
      const x = DOOR[i] + (DOOR[1 - i] - DOOR[i]) * e, y = DY + (i ? 1 : -1) * Math.sin(e * Math.PI) * 60, g = gate[i];
      Draw.door(x, y, { open: clamp(g.open / 0.2, 0, 1), bad: g.bad > 0, mood: g.bad > 0 ? 'wow' : g.mood > 0 ? 'joy' : game.over ? 'cry' : 'idle', t: time + i, look: x < 240 ? 0.7 : -0.7 });
      if (!big) Draw.rule(x, y - 112, game.doors[i], 1 + (g.hint > 0 ? Math.sin(time * 18) * 0.06 : 0), g.hint > 0 ? 1 : 0);
    });

    for (let i = game.belt.length - 1; i >= 0; i--) {
      const p = game.belt[i], y = beltY(p.p), late = !i && p.p > 0.78 ? Math.sin(time * 40) * (p.p - 0.78) * 14 : 0, born = clamp(p.p / 0.05, 0, 1);
      Draw.parcel(240 + late + (i ? 0 : nudge), y, p, { veil: p.veil, size: (i ? 0.86 : 1.06) * (0.6 + born * 0.4), glow: i ? 0 : 0.7 + Math.sin(time * 7) * 0.3, rot: i ? 0 : nudge * 0.006 });
    }
    flies.forEach(f => {
      if (f.bad) { const q = clamp(f.t / 0.16, 0, 1), z = clamp((f.t - 0.16) / 0.5, 0, 1); ctx.globalAlpha = 1 - z * z; Draw.parcel(f.x + (f.tx - f.x) * (q * 0.7 - z * 0.25), f.y + (f.ty - f.y) * q * 0.7 + z * z * 160, f.p, { rot: z * 5 }); ctx.globalAlpha = 1; return; }
      if (f.fall) { const q = f.t / 0.5; ctx.globalAlpha = clamp((1 - q) * 3, 0, 1); Draw.parcel(f.x, f.y + q * q * 130, f.p, { rot: q * 4, size: 1.06 }); ctx.globalAlpha = 1; return; }
      const q = f.t / 0.2, x = f.x + (f.tx - f.x) * q, y = f.y + (f.ty - f.y) * q - Math.sin(q * Math.PI) * 30;
      if (f.ghost) Draw.ghost(x, y + 26, { size: 0.8, mood: 'joy', t: time, arms: 1, tint: '#e8f6ff' });
      Draw.parcel(x, y, f.p, { size: 1.06 - q * 0.5, rot: (f.tx > 240 ? 1 : f.tx < 240 ? -1 : 0) * q * 1.2 });
    });
    if (game.helpers > 0) for (let i = 0; i < 4; i++) { const a = time * 3 + i * 1.57; Draw.ghost(240 + Math.cos(a) * 112, 310 + Math.sin(a) * 92, { size: 0.62, mood: 'joy', t: time + i, tint: ['#ffe3ec', '#e3f4ff', '#fff6cf', '#e6f9e0'][i], arms: 1 }); }

    if (big) { // 새 규칙을 크게
      const s = big * (1 + Math.sin(clamp(game.t / 0.4, 0, 1) * Math.PI) * 0.12);
      [0, 1].forEach(i => {
        const x = 240 + (i ? 96 : -96), y = 330;
        Draw.rule(x, y, game.doors[i], 1.75 * s, 0);
        const d = i ? 1 : -1, q = x + d * (8 + Math.sin(time * 9) * 5), v = y + 104;
        ctx.globalAlpha = big;
        Draw.poly([[q - d * 30, v - 9], [q + d * 4, v - 9], [q + d * 4, v - 22], [q + d * 32, v], [q + d * 4, v + 22], [q + d * 4, v + 9], [q - d * 30, v + 9]], '#ffb52e', 4, 2);
        ctx.globalAlpha = 1;
      });
      if (Logic.levelAt(game.lv).none) { ctx.globalAlpha = big; Draw.text('둘 다 아니면 ↓', 240, 478, 26, '#8fe0a0'); ctx.globalAlpha = 1; }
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
      Draw.text(banner.str, 240, 200, 50 * (1 + Math.max(0, 0.2 - banner.t) * 2), '#ffb27a');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function hud() {
    const { score, lv, lives } = game, L = Logic.levelAt(lv);
    const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    if ($('score').textContent !== points(score)) { $('score').textContent = points(score); bump('score', 'bump'); }
    set('lv', 'Lv.' + lv);
    set('lives', '♥'.repeat(lives) + '<i>' + '♥'.repeat(CFG.lives - lives) + '</i>');
    $('goalBar').style.width = (game.phase === 'clear' ? 100 : clamp((game.set * L.n + L.n - game.left - game.belt.length) / (L.n * L.sets), 0, 1) * 100) + '%';
  }

  function animate(dt) {
    shake = Math.max(0, shake - dt);
    if (!held) nudge *= Math.exp(-dt * 18);
    gate.forEach(d => { for (const q in d) d[q] = Math.max(0, d[q] - dt); });
    parts = parts.filter(p => { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return (p.t += dt) < p.life; });
    fx = fx.filter(f => (f.t += dt) < f.life);
    flies = flies.filter(f => (f.t += dt) < (f.bad ? 0.66 : f.fall ? 0.5 : 0.2));
    if (banner && (banner.t += dt) > 1.3) banner = null;
  }

  function play(dt) {
    const demo = mode === 'title';
    if (demo) { // 타이틀 뒤에서 혼자 하기
      const p = game.belt[0];
      if (p && !p.veil && p.p > 0.4) Logic.send(game, Logic.answers(game, p)[0]);
      game.lives = CFG.lives;
    }
    Logic.step(game, dt);
    if (game.phase === 'play' && !game.turned) roll += dt / Logic.levelAt(game.lv).run * (END - TOP) * (game.helpers ? 1.6 : 1);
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

  /* ---------- 입력: 쓸어 넘기기 · 문 누르기 · 방향키 ---------- */
  function send(side) {
    if (mode !== 'play' || freeze > 0.2) return;
    if (side === 'down' && !Logic.levelAt(game.lv).none) return; // 아직 아래 구멍이 없다
    Logic.send(game, side);
  }
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0) return;
    held = { id: e.pointerId, x: e.clientX, y: e.clientY, done: false };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 이미 뗀 손가락 */ }
  });
  canvas.addEventListener('pointermove', e => {
    if (!held || e.pointerId !== held.id || held.done) return;
    const x = (e.clientX - held.x) / view.s, y = (e.clientY - held.y) / view.s;
    nudge = clamp(x, -30, 30);
    if (Math.abs(x) > 30 && Math.abs(x) > Math.abs(y)) { held.done = true; nudge = 0; send(x < 0 ? 'left' : 'right'); }
    else if (y > 34 && y > Math.abs(x)) { held.done = true; nudge = 0; send('down'); }
  });
  canvas.addEventListener('pointerup', e => {
    if (!held || e.pointerId !== held.id) return;
    const x = (e.clientX - view.x) / view.s, y = (e.clientY - view.y) / view.s, tap = !held.done && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 14;
    held = null;
    if (!tap) return;
    if (x < 165) send('left'); else if (x > 315) send('right'); else if (y > END + 40) send('down');
  });
  canvas.addEventListener('pointercancel', () => { held = null; });
  document.addEventListener('contextmenu', e => e.preventDefault());
  const KEY = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'down', KeyS: 'down' };
  window.addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
    } else if (KEY[e.code] && mode === 'play') { e.preventDefault(); send(KEY[e.code]); }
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
      Draw.parcel(60, 96, { color: 0, shape: 0, mark: 0 }, { size: 0.95, rot: -0.12 }); Draw.parcel(262, 98, { color: 1, shape: 1, mark: 1 }, { size: 0.95, rot: 0.1 });
      Draw.ghost(160, 98, { size: 1.25, mood, arms: 1, t: 0.4 });
      Draw.parcel(160, 32, { color: 2, shape: 2, mark: 2 }, { size: 0.78, rot: 0.08 });
    });
  }
  function help() {
    Sound.init();
    const PICS = {
      rule: () => { Draw.rule(32, 42, { key: 'color', v: 0 }, 0.62); Draw.rule(82, 42, { key: 'mark', v: 1 }, 0.62); Draw.parcel(58, 90, { color: 0, shape: 1, mark: 0 }, { size: 0.55 }); },
      swipe: () => { Draw.parcel(36, 58, { color: 1, shape: 0, mark: 0 }, { size: 0.95, rot: 0.1 }); Draw.poly([[70, 50], [86, 50], [86, 38], [108, 58], [86, 78], [86, 66], [70, 66]], '#ffb52e', 4); },
      nots: () => { Draw.rule(56, 56, { key: 'color', v: 1, not: true }, 1.05); },
      down: () => { Draw.parcel(56, 36, { color: 2, shape: 2, mark: 2 }, { size: 0.85 }); Draw.poly([[48, 70], [64, 70], [64, 84], [76, 84], [56, 106], [36, 84], [48, 84]], '#8fe0a0', 4); },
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
