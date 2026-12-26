// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic, FLOOR = CFG.floor, TABLE = 560;
  const BEST = 'plate-bear-best', SEEN = 'plate-bear-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], falls = [], flies = [], banner = null;
  let freeze = 0, shake = 0, squash = 0, cheer = 0, ouch = 0, busy = 0, walkT = 0, held = false;
  const keys = { l: false, r: false, s: false }, hops = [0, 0, 0];

  const readBest = () => { try { return +localStorage.getItem(BEST) || 0; } catch (e) { return 0; } };
  const writeBest = v => { try { localStorage.setItem(BEST, v); } catch (e) { /* 저장 불가 환경 */ } };
  const points = v => v.toLocaleString('ko-KR') + '점';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const s = Math.min(W / CFG.w, H / CFG.h);
    view = { s, x: (W - CFG.w * s) / 2, y: (H - CFG.h * s) * 0.62 };
  }

  /* ---------- 흐름 ---------- */
  function show(name) {
    ['notes', 'title', 'help', 'pause', 'result'].forEach(id => $(id).hidden = id !== name);
  }

  const music = () => Sound.startMusic(() => Math.min(1.5, 1 + (game.lv - 1) * 0.035) * (game.lives === 1 ? 1.12 : 1));

  function reset() {
    game = Logic.createGame();
    fx = []; parts = []; falls = []; flies = []; banner = null;
    freeze = shake = squash = cheer = ouch = busy = 0;
    keys.l = keys.r = keys.s = held = false;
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
    freeze = 0.8; // 휘청이던 중이면 다시 볼 틈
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
      $('resultLv').textContent = `레벨 ${ended.lv} · 대접한 손님 ${ended.served} · 가장 높이 ${ended.tallest}접시`;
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
    const live = mode === 'play';
    if (live) Sound.play(e);
    const tx = e.table === undefined ? 240 : CFG.tables[e.table];
    switch (e.type) {
      case 'level': banner = { str: '레벨 ' + e.lv, t: 0 }; break;
      case 'load': squash = 0.16; busy = 0.3; if (e.gold) popup('황금 접시!', game.x + 60, 270, '#ffd23c', 24); if (live) buzz(8); break;
      case 'serve':
        flies.push({ x: e.x, y: e.y, tx, ty: TABLE, d: e.dish, t: 0 });
        popup('+' + e.points, tx + 34, TABLE - 90 - e.n * 5, e.dish.gold ? '#ffd23c' : '#fff', 18 + Math.min(12, e.points / 8), 0.6);
        if (live) buzz(10);
        break;
      case 'done':
        cheer = 0.8; hops[e.table] = 0.8;
        spray(tx, TABLE - 40, 13, ['#ff8fa3', '#fff27a', '#fff'], 230, 'heart');
        popup(e.combo > 1 ? '맛있다! ×' + e.combo : '맛있다!', tx, TABLE + 72, '#ffd1dc', 27 + Math.min(10, e.combo), 1);
        if (live) buzz([14, 30, 20]);
        break;
      case 'close': cheer = 0.5; popup('아슬아슬! +' + e.points, game.x, 250, '#fff27a', 28, 1); spray(game.x, 330, 9, ['#fff27a', '#fff'], 230, 'star'); break;
      case 'crash':
        shake = 0.2; freeze = 0.06; ouch = 1;
        e.out.forEach((o, i) => falls.push({ x: o.x, y: o.y, d: o.dish, vx: e.side * (90 + Math.random() * 150), vy: -80 - Math.random() * 160, a: 0, w: e.side * (3 + Math.random() * 6), t: 0, low: FLOOR - 4 + Math.random() * 14 }));
        popup('와장창!', game.x + e.side * 40, 300, '#ff9fa0', 40, 1);
        if (live) buzz([50, 30, 50, 30, 30]);
        break;
      case 'trip': ouch = 0.7; popup('냐앙!', e.x, FLOOR - 60, '#cdd4e2', 32); spray(e.x, FLOOR - 10, 8, ['#fff', '#cdd4e2'], 180); if (live) buzz(40); break;
      case 'leave': popup('너무 늦어!', tx, TABLE - 96, '#ff9fa0', 27, 1.1); shake = 0.12; if (live) { bump('lives', 'hit'); buzz([50, 40, 50]); } break;
      case 'clear': cheer = 1.4; if (e.clean) { popup('완벽한 서빙!', 240, 250, '#ffd1dc', 42, 1.2, true); popup('+' + e.points, 240, 296, '#fff27a', 30, 1.2, true); } else popup('모두 배불러!', 240, 260, '#ffd1dc', 38, 1.2, true); break;
      case 'over': if (live) finish(); break;
    }
  }

  /* ---------- 장면 ---------- */
  function drawStack() {
    const n = game.stack.length;
    game.stack.forEach((d, i) => {
      let [x, y, a] = Logic.slot(game, i);
      const q = squash / 0.16, late = i === n - 1 ? q * q * 40 : 0; // 새 접시는 위에서 톡 떨어진다
      Draw.dish(x, y + 5 - late + Math.sin(q * Math.PI) * (i / n) * 5, d, a);
    });
  }

  function drawArrow() { // 처음에는 어디로 갈지 알려 준다
    if (mode !== 'play' || game.lv > 1 || game.served > 1 || game.phase !== 'play') return;
    const q = game.guests.find(o => o && !o.gone);
    if (!q) return;
    const need = q.want - q.got.length, x = game.stack.length >= need || (game.stack.length && game.x > CFG.kitchen) ? CFG.tables[game.guests.indexOf(q)] : 52;
    if (Math.abs(x - game.x) < 34) return;
    const y = FLOOR - 26 + Math.sin(time * 7) * 6;
    Draw.poly([[x - 8, y - 34], [x + 8, y - 34], [x + 8, y - 16], [x + 19, y - 16], [x, y + 4], [x - 19, y - 16], [x - 8, y - 16]], '#ffb52e', 4, 2);
  }

  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    if (shake > 0) ctx.translate(Math.sin(time * 70) * shake * 14, 0);
    const l = -view.x / view.s - 12, t = -view.y / view.s - 6, r = l + W / view.s + 24;
    Draw.room(l, t, r, t + H / view.s + 12, game.lv, FLOOR, time);
    const w = game.wind;
    if (w) {
      const on = w.t > CFG.wind.warn, x = w.dir > 0 ? 112 : 440;
      Draw.fan(x, 300, time, on, w.dir);
      if (on) for (let i = 0; i < 7; i++) { const k = (time * 1.6 + i * 0.37) % 1, u = w.dir > 0 ? 130 + k * 340 : 420 - k * 340, y = 230 + i * 24; ctx.globalAlpha = Math.sin(k * Math.PI) * 0.8; Draw.stroke([[u, y], [u + 18, y - 4], [u + 40, y + 3], [u + 60, y]], 4, '#fff'); ctx.globalAlpha = 1; }
    }
    Draw.kitchen(FLOOR, time, busy > 0 ? 1 : 0);
    if (game.cat) Draw.cat(game.cat.x, FLOOR + 2, time, game.cat.awake, game.cat.dir);
    const near = game.stack.length ? Math.abs(game.lean) / Logic.limit(game.stack.length) : 0, run = clamp(Math.abs(game.v) / 170, 0, 1), sneaky = Math.abs(game.v) > 12 && Math.abs(game.v) < CFG.cat.quiet ? 1 : 0;
    Draw.bear(game.x, FLOOR, CFG.tray, { step: walkT, run, tip: sneaky, tilt: clamp(game.v / 250, -1, 1) * 0.05, t: time, look: clamp(game.v / 120, -1, 1), mood: ouch > 0 || game.over ? 'cry' : near > 0.6 ? 'wow' : cheer > 0 ? 'joy' : 'idle' });
    drawStack();
    drawArrow();
    CFG.tables.forEach((x, i) => {
      const g = game.guests[i], q = g ? g.wait / g.full : 1;
      Draw.table(x, TABLE, g, { q, t: time + i, slide: g && g.gone && !g.happy ? 1 - g.gone / CFG.leave : g && g.t < 0.3 ? 1 - g.t / 0.3 : 0, hop: g && g.happy ? Math.abs(Math.sin(hops[i] * 14)) * 12 : 0, mood: g ? g.happy ? 'joy' : g.gone || q < 0.25 ? 'cry' : g.got.length ? 'joy' : 'idle' : 'idle' });
    });
    flies.forEach(f => { const k = f.t / 0.22; Draw.dish(f.x + (f.tx - f.x) * k, f.y + (f.ty - f.y) * k * k - Math.sin(k * Math.PI) * 24, f.d, 0, 1 - k * 0.2); });
    falls.forEach(f => { ctx.globalAlpha = clamp((1.5 - f.t) * 3, 0, 1); Draw.dish(f.x, f.y, f.d, f.a); ctx.globalAlpha = 1; });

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
      Draw.text(banner.str, 240, 210, 50 * (1 + Math.max(0, 0.2 - banner.t) * 2), '#ffb27a');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function hud() {
    const { score, lv, lives } = game, n = Logic.levelAt(lv).n;
    const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    if ($('score').textContent !== points(score)) { $('score').textContent = points(score); bump('score', 'bump'); }
    set('lv', 'Lv.' + lv);
    set('lives', '♥'.repeat(lives) + '<i>' + '♥'.repeat(CFG.lives - lives) + '</i>');
    $('goalBar').style.width = clamp(1 - (game.left + game.guests.filter(q => q && !q.gone).length) / n, 0, 1) * 100 + '%';
  }

  function animate(dt) {
    shake = Math.max(0, shake - dt); squash = Math.max(0, squash - dt); cheer = Math.max(0, cheer - dt); ouch = Math.max(0, ouch - dt); busy = Math.max(0, busy - dt);
    hops.forEach((v, i) => { hops[i] = Math.max(0, v - dt); });
    walkT += Math.abs(game.v) * dt * 0.075;
    parts = parts.filter(p => { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return (p.t += dt) < p.life; });
    fx = fx.filter(f => (f.t += dt) < f.life);
    flies = flies.filter(f => (f.t += dt) < 0.22);
    falls = falls.filter(f => {
      if (f.y < f.low || f.vy < 0) { f.vy += 1100 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.w * dt; if (f.y >= f.low) { f.y = f.low; spray(f.x, f.y, 5, ['#fff', '#ffd1dc', '#ffe08a'], 200); } }
      return (f.t += dt) < 1.5;
    });
    if (banner && (banner.t += dt) > 1.3) banner = null;
  }

  function play(dt) {
    const demo = mode === 'title';
    if (demo) { // 타이틀 뒤에서 혼자 하기
      const d = Logic.plan(game, 5).x - game.x, v = game.cat && Math.abs(game.cat.x - game.x) < 75 ? 100 : 170;
      game.to = game.x + clamp(d * 3, -v, v) / CFG.follow;
      game.lives = CFG.lives;
    } else { game.dir = (keys.r ? 1 : 0) - (keys.l ? 1 : 0); game.slow = keys.s; }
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

  /* ---------- 입력: 손가락 쪽으로 걷기 · 방향키 ---------- */
  function point(e) { if (mode === 'play') game.to = clamp((e.clientX - view.x) / view.s, CFG.left, CFG.right); }
  function drop(e) { if (e.pointerId === held) { held = false; game.to = null; } }
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0) return;
    held = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 이미 뗀 손가락 */ }
    point(e);
  });
  canvas.addEventListener('pointermove', e => { if (e.pointerId === held) point(e); });
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);
  document.addEventListener('contextmenu', e => e.preventDefault());
  const LEFT = ['ArrowLeft', 'KeyA'], RIGHT = ['ArrowRight', 'KeyD'], SLOW = ['ArrowDown', 'KeyS'];
  window.addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
    } else if (LEFT.includes(e.code)) keys.l = true; else if (RIGHT.includes(e.code)) keys.r = true; else if (SLOW.includes(e.code)) keys.s = true;
    else return;
    if (mode === 'play') e.preventDefault();
  });
  window.addEventListener('keyup', e => { if (LEFT.includes(e.code)) keys.l = false; if (RIGHT.includes(e.code)) keys.r = false; if (SLOW.includes(e.code)) keys.s = false; });
  window.addEventListener('blur', () => { keys.l = keys.r = keys.s = held = false; game.to = null; });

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
  const FOODS = ['pancake', 'cake', 'burger', 'pudding', 'sushi', 'soup'];
  function picture(cv, mood) {
    sketch(cv, c => {
      c.scale(1.3, 1.3);
      c.save(); c.translate(150, 148); c.scale(0.72, 0.72); Draw.bear(0, 0, CFG.tray, { mood: mood === 'cry' ? 'cry' : 'joy', t: 0.3 }); c.restore();
      if (mood === 'cry') [[70, 134, -0.6], [100, 142, 0.9], [204, 138, 0.5], [232, 130, -0.9]].forEach(([x, y, a], i) => Draw.dish(x, y, { food: FOODS[i], hue: i }, a));
      else for (let i = 0; i < 5; i++) Draw.dish(150 + i * i * 1.6, 70 - i * 13, { food: FOODS[i], hue: i % 4, gold: i === 3 }, i * 0.05, 0.8);
      Draw.face(48, 84, 'pig', { mood, size: 0.72, t: 0.3 }); Draw.face(252, 84, 'rabbit', { mood, size: 0.72, t: 0.3 });
    });
  }
  function help() {
    Sound.init();
    const small = (c, x, y, s, o) => { c.save(); c.translate(x, y); c.scale(s, s); Draw.bear(0, 0, CFG.tray, { t: 0.3, ...o }); c.restore(); };
    const PICS = {
      walk: c => { small(c, 36, 108, 0.72, { look: 1, tilt: 0.05, run: 1, step: 1 }); Draw.poly([[70, 62], [88, 62], [88, 50], [108, 70], [88, 90], [88, 78], [70, 78]], '#ffb52e', 4); },
      load: c => { small(c, 56, 112, 0.6, { mood: 'joy' }); [0, 1, 2, 3].forEach(i => Draw.dish(56, 47 - i * 11, { food: FOODS[i], hue: i }, 0, 0.66)); },
      lean: c => { small(c, 50, 112, 0.6, { mood: 'wow', tilt: 0.05 }); [0, 1, 2, 3].forEach(i => Draw.dish(52 + i * i * 2.6, 47 - i * 10, { food: FOODS[i + 1], hue: i }, i * 0.12, 0.66)); },
      trap: () => { Draw.cat(58, 100, 0.2, false, 1); Draw.fan(76, 32, 0.2, true, 1); },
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
