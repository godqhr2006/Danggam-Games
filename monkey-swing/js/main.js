// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic, WATER = CFG.river;
  const BEST = 'monkey-swing-best', SEEN = 'monkey-swing-help';
  const VIEW = 580, LEAD = 190; // 보이는 너비, 잡은 덩굴이 놓이는 자리

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 }, cam = 0;

  let fx = [], parts = [], babies = [], banner = null;
  let freeze = 0, flash = 0, shake = 0, cheer = 0, ouch = 0, punch = 0, spin = 0, joy = 0, joyAt = null, sunk = null, plan = null;
  let puffs = [];

  const readBest = () => { try { return +localStorage.getItem(BEST) || 0; } catch (e) { return 0; } };
  const writeBest = v => { try { localStorage.setItem(BEST, v); } catch (e) { /* 저장 불가 환경 */ } };
  const points = v => v.toLocaleString('ko-KR') + '점';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // 너비 580 × 높이 640이 늘 다 보이게 맞춘다. 남는 곳에는 하늘과 강이 더 보인다
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const s = Math.min(W / VIEW, H / CFG.h);
    view = { s, x: Math.min((W - VIEW * s) / 2, 220 * s), y: (H - CFG.h * s) * 0.45 };
  }

  /* ---------- 흐름 ---------- */
  function show(name) {
    ['notes', 'title', 'help', 'pause', 'result'].forEach(id => $(id).hidden = id !== name);
  }

  const music = () => Sound.startMusic(() => Logic.levelAt(game.lv).pace * (game.lives === 1 ? 1.12 : 1));

  function reset() {
    game = Logic.createGame();
    cam = game.vine.x - LEAD;
    fx = []; parts = []; babies = []; puffs = []; banner = sunk = joyAt = plan = null;
    freeze = flash = shake = cheer = ouch = punch = spin = joy = 0;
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
    freeze = 0.8; // 날던 중이면 다시 볼 틈
    popup('준비!', cam + VIEW / 2, 330, '#fff27a', 48, 0.8, true);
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
      $('resultLv').textContent = `레벨 ${ended.lv} · 데려온 아기 ${ended.saved} · 가장 긴 줄 ${ended.best}`;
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

  function handle(e) {
    const live = mode === 'play';
    if (live) Sound.play(e);
    switch (e.type) {
      case 'release':
        spray(e.x, e.y, e.perfect ? 12 : 4, e.perfect ? ['#fff27a', '#fff'] : ['#a5d977'], e.perfect ? 240 : 110, e.perfect ? 'star' : '');
        spin = e.perfect ? 1 : 0;
        if (e.perfect) popup(e.combo > 1 ? '공중제비 ×' + e.combo : '공중제비!', e.x + 30, e.y - 46, e.combo >= 5 ? '#ffb27a' : '#fff27a', 25 + e.combo);
        if (live) buzz(e.perfect ? 22 : 8);
        break;
      case 'grab':
        punch = 0.22; spin = 0;
        spray(e.x, e.y, 7, ['#a5d977', '#79b85a'], 150, 'leaf');
        if (e.points) popup('+' + e.points, e.x + 34, e.y - 14, '#fff', 20, 0.6);
        if (live) buzz(12);
        break;
      case 'banana':
        spray(e.x, e.y, 7, ['#ffdd4a', '#fff'], 150);
        popup('+' + e.points, e.x, e.y - 18, '#fff27a', 18, 0.55);
        break;
      case 'baby':
        cheer = 0.6;
        spray(e.x, e.y - 40, 9, ['#ff9fb0', '#ffd86b', '#a5d6f2'], 190);
        popup(e.n > 1 ? e.n + '마리!' : '꽉 잡아!', e.x, e.y - 56, '#ffd1dc', 24 + Math.min(14, e.n * 1.6));
        if (live) buzz(18);
        break;
      case 'home':
        joy = 1.6; joyAt = e.x; cheer = 1.4;
        e.babies.forEach((b, i) => babies.push({ ...b, x0: b.x, y0: b.y, to: [e.x + 87, e.y + 92], wait: 0.1 + i * 0.1, t: 0, home: true }));
        popup(e.n ? `아기 ${e.n}마리 도착!` : '집이다!', e.x + 30, 236, '#ffd1dc', 32 + Math.min(12, e.n), 1.5, true);
        popup('+' + e.points.toLocaleString('ko-KR'), e.x + 30, 278, '#fff27a', 30 + Math.min(18, e.n * 2), 1.5, true);
        spray(e.x + 80, e.y + 60, 14 + e.n * 2, ['#ff8fa3', '#fff27a', '#fff'], 300, 'heart');
        if (live) buzz([20, 30, 20, 30, 40]);
        break;
      case 'level':
        if (e.lv > 1) banner = { str: '레벨 ' + e.lv + '!', t: -0.9 };
        break;
      case 'heal': popup('♥ 하트 하나 더!', cam + VIEW / 2, 350, '#ff9fb0', 30, 1.6, true); break;
      case 'crack':
        spray(e.x, e.y + 20, 6, ['#c9a45c', '#fff'], 120);
        popup('찌직…', e.x, e.y + 46, '#ffb27a', 24, 0.7);
        break;
      case 'snap':
        ouch = 0.8;
        spray(e.x, e.y + 20, 14, ['#c9a45c', '#79b85a'], 220, 'leaf');
        popup('뚝!', e.x, e.y + 60, '#ff9fa0', 40);
        break;
      case 'splash':
        sunk = { x: e.x, t: 0 }; shake = 0.15;
        puffs.push({ x: e.x, t: 0 });
        spray(e.x, e.y - 6, 26, ['#cdefff', '#fff', '#8fd3ea'], 420);
        popup('풍덩!', e.x, e.y - 80, '#cdefff', 42, 1);
        if (live) { bump('lives', 'hit'); buzz([50, 40, 50]); }
        break;
      case 'back': sunk = null; spray(e.x, e.y, 6, ['#a5d977'], 140, 'leaf'); break;
      case 'hippo':
        cheer = 0.6;
        spray(e.x, e.y, 14, ['#cdefff', '#fff'], 260);
        popup('뽀잉!', e.x, e.y - 50, '#e0cdf2', 36);
        if (live) buzz(30);
        break;
      case 'sting':
        ouch = 0.7; freeze = 0.07; shake = 0.15;
        popup('따끔!', e.x, e.y - 34, '#ffd23c', 32);
        spray(e.x, e.y, 10, ['#ffd23c', '#fff'], 220, 'star');
        break;
      case 'ouch': if (live) { bump('lives', 'hit'); buzz([40, 30, 40]); } break;
      case 'bite':
        freeze = 0.08; shake = 0.2;
        popup('앙!', e.x, e.y - 20, '#b9e6a0', 40);
        break;
      case 'lose':
        e.babies.forEach((b, i) => babies.push({ ...b, x0: b.x, y0: b.y, vx: -60 + i * 25 + Math.random() * 40, vy: -260 - Math.random() * 120, t: 0, home: false }));
        if (e.why !== 'splash') ouch = 0.8;
        if (live) buzz([30, 30, 30]);
        break;
      case 'over': if (live) finish(); break;
    }
  }

  /* ---------- 장면 ---------- */
  function drawVines(l, r) {
    for (const v of game.vines) {
      if (v.x < l - 260 || v.x > r + 260 || v.gone) continue;
      const x = Logic.anchorX(v, game.time), held = game.phase === 'swing' && game.vine === v;
      if (v.home) Draw.house(v.x, v.y, WATER, v.used ? Math.max(1, game.saved) : 1, joyAt === v.x ? joy : 0, time);
      Draw.branch(v.x, v.y, v.move ? v.move.w : 0, time);
      if (held) {
        const left = v.tear ? v.tear - game.turns : 9;
        const ready = game.w > 0 && game.a >= CFG.perfect[0] && game.a <= CFG.perfect[1];
        Draw.vine(x, v.y, game.m.x, game.m.y, v.len, { home: v.home, held, t: time, glow: ready ? 1 : 0, crack: left <= 2 ? Math.max(1, left) : 0 });
      } else {
        const sway = Math.sin(time * 1.3 + v.id) * 0.03;
        Draw.vine(x, v.y, x + Math.sin(sway) * v.len, v.y + Math.cos(sway) * v.len, v.len, { home: v.home, t: time });
      }
      if (v.move) Draw.worm(x, v.y, time);
    }
  }

  function drawTail() {
    const m = game.m, up = game.phase === 'splash';
    if (up) return;
    game.tail.forEach((b, i) => { const p = i ? game.tail[i - 1] : { x: m.x + (b.x - m.x) * 0.55, y: m.y + (b.y - m.y) * 0.55 }; Draw.stroke([[p.x, p.y + 6], [b.x, b.y - 8]], 6.5); Draw.stroke([[p.x, p.y + 6], [b.x, b.y - 8]], 2.8, '#d9a05f'); });
    for (let i = game.tail.length - 1; i >= 0; i--) {
      const b = game.tail[i], p = i ? game.tail[i - 1] : m;
      Draw.baby(b.x, b.y, b.look, { size: 1.18, t: time + i, rot: Math.atan2(p.x - b.x, b.y - p.y) * 0.8, mood: ouch > 0 ? 'ouch' : cheer > 0 ? 'joy' : game.phase === 'fly' && game.m.vy > 200 ? 'wow' : 'happy' });
    }
  }

  function drawMonkey() {
    const m = game.m;
    if (game.phase === 'splash') { // 거북이를 타고 돌아온다
      if (!sunk) return;
      const k = clamp((game.air / CFG.splash - 0.22) / 0.62, 0, 1), to = game.vine.x - 60, x = sunk.x + (to - sunk.x) * (k * k * (3 - 2 * k)), hop = clamp((game.air / CFG.splash - 0.86) / 0.14, 0, 1);
      ctx.save();
      if (to < sunk.x) { ctx.translate(x * 2, 0); ctx.scale(-1, 1); }
      Draw.turtle(x, WATER, time);
      ctx.restore();
      Draw.monkey(x, WATER - 112 - hop * 160 + Math.sin(time * 6) * 2, { mood: 'ouch', t: time, hang: false, wave: 1, size: 1.15 });
      return;
    }
    const swinging = game.phase === 'swing', q = Math.max(0, punch) * Math.sin(punch * 40) * 0.5;
    ctx.save();
    ctx.translate(m.x, m.y); ctx.scale(1 - q, 1 + q); ctx.translate(-m.x, -m.y);
    const mood = ouch > 0 ? 'ouch' : cheer > 0 || (!swinging && game.perfect) ? 'joy' : !swinging && m.vy > 260 ? 'wow' : 'happy';
    if (swinging) Draw.monkey(m.x, m.y, { rot: -game.a * 0.85 - clamp(game.w * 0.06, -0.3, 0.3), mood, t: time, wave: game.w > 0 ? 1 : 0, size: 1.22 });
    else if (spin) { const k = clamp(game.air / 0.55, 0, 1); Draw.monkey(m.x, m.y, { rot: (1 - Math.pow(1 - k, 2)) * Math.PI * 2, mood, t: time, tuck: k < 1 ? 1 : 0.01, hang: false, wave: 1, size: 1.22 }); }
    else Draw.monkey(m.x, m.y, { rot: clamp(-m.vx * 0.0011 + m.vy * 0.0004, -0.6, 0.6), mood, t: time, hang: false, wave: 1, size: 1.22 });
    ctx.restore();
  }

  // 처음 몇 번은 지금 놓으면 어디로 갈지 점으로 보여 준다
  function drawGuide() {
    if (game.phase !== 'swing' || game.lv > 1 || game.grabbed > 6 || game.w <= 0.3 || game.a < -0.35 || mode === 'over') return;
    const s = game.w * game.len * CFG.boost, ok = Logic.willGrab(game);
    let { x, y } = game.m, vx = Math.cos(game.a) * s, vy = -Math.sin(game.a) * s;
    ctx.globalAlpha = ok ? 0.95 : 0.4;
    for (let i = 1; i < 13; i++) {
      for (let k = 0; k < 4; k++) { vy += CFG.flyG / 60; x += vx / 60; y += vy / 60; }
      if (y > WATER) break;
      Draw.oval(x, y, 6 - i * 0.25, 6 - i * 0.25, ok ? '#fff27a' : '#fff', 2.2, i);
    }
    ctx.globalAlpha = 1;
  }

  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    if (shake > 0) ctx.translate(0, Math.sin(time * 70) * shake * 16);
    ctx.translate(-cam, 0);
    const l = cam - view.x / view.s - 2, r = l + W / view.s + 4, t = -view.y / view.s - 6, b = t + H / view.s + 12;
    const S = Draw.jungle(l, r, t, b, cam, game.lv, time, WATER);
    drawVines(l, r);
    Draw.canopy(l, r, t, S);

    game.hippos.forEach(h => { if (h.x > l - 80 && h.x < r + 80) Draw.hippo(h.x, WATER, h.dip, time); });
    game.crocs.forEach(c => {
      if (c.x < l - 80 || c.x > r + 80) return;
      const up = Logic.crocUp(c, game.time), k = (game.time + c.p) % CFG.croc.period;
      Draw.croc(c.x, WATER, up, !up && k > CFG.croc.warn - 0.55 && k < CFG.croc.warn, time, CFG.croc.high);
    });
    if (game.phase === 'splash') drawMonkey();
    Draw.waves(l, r, WATER + 14, time, S);

    game.items.forEach(o => { if (o.x > l - 40 && o.x < r + 40) { if (o.kind === 'baby') Draw.balloonBaby(o.x, o.y, o.look, time); else Draw.banana(o.x, o.y, time); } });
    drawGuide();
    drawTail();
    if (game.phase !== 'splash') drawMonkey();
    game.bees.forEach(o => { if (o.x > l - 60 && o.x < r + 60) { if (o.hit) ctx.globalAlpha = 0.45; Draw.bee(o.x, Logic.beeY(o, game.time), time); ctx.globalAlpha = 1; } });

    babies.forEach(o => {
      if (o.home) { const k = clamp((o.t - o.wait) / 0.35, 0, 1); if (k < 1) Draw.baby(o.x0 + (o.to[0] - o.x0) * k, o.y0 + (o.to[1] - o.y0) * k - Math.sin(k * Math.PI) * 70, o.look, { t: time, mood: 'joy', arms: 'wave', rot: k * 6.28, size: 1.15 }); return; }
      if (o.t < o.fall) Draw.baby(o.x, o.y, o.look, { t: time, mood: 'ouch', arms: 'wave', rot: o.t * 5 });
      else { ctx.globalAlpha = clamp(3 - (o.t - o.fall), 0, 1); Draw.oval(o.x, WATER + 6, 19, 9, '#ffd86b', 3, 2); Draw.baby(o.x, WATER - 8 + Math.sin(time * 4 + o.x) * 2, o.look, { t: time, arms: 'wave' }); ctx.globalAlpha = 1; } // 튜브를 타고 간다
    });

    parts.forEach(p => {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      if (p.shape === 'heart') Draw.heart(p.x, p.y, p.r * 1.4, p.color, 1.5);
      else if (p.shape === 'star') Draw.star(p.x, p.y, p.r * 1.5, p.color, 1.5, p.t * 8);
      else Draw.oval(p.x, p.y, p.r * (p.shape === 'leaf' ? 1.5 : 1), p.r * 0.85, p.color, 1.5, p.r);
    });
    fx.forEach(f => {
      const half = f.str.length * f.size * 0.42; // 화면 밖으로 잘리지 않게
      ctx.globalAlpha = clamp((f.life - f.t) * 5, 0, 1);
      Draw.text(f.str, clamp(f.x, cam + half, Math.max(cam + half, cam + VIEW - half)), Math.max(80, f.y) - (f.still ? 0 : f.t * 38), f.size * (1 + Math.max(0, 0.12 - f.t) * 4), f.color);
    });
    if (banner && banner.t > 0) {
      ctx.globalAlpha = clamp((1.2 - banner.t) * 3, 0, 1);
      Draw.text(banner.str, cam + VIEW / 2, 190, 52 * (1 + Math.max(0, 0.2 - banner.t) * 2), '#ffb27a');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (flash > 0) { ctx.fillStyle = `rgba(255,250,225,${flash})`; ctx.fillRect(0, 0, W, H); }
  }

  function hud() {
    const { score, lv, lives } = game;
    const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    if ($('score').textContent !== points(score)) { $('score').textContent = points(score); bump('score', 'bump'); }
    set('lv', 'Lv.' + lv);
    set('lives', '♥'.repeat(lives) + '<i>' + '♥'.repeat(CFG.lives - lives) + '</i>');
    $('goalBar').style.width = clamp(game.inLv / Logic.levelAt(lv).vines, 0, 1) * 100 + '%';
  }

  function animate(dt) {
    flash = Math.max(0, flash - dt * 1.4); shake = Math.max(0, shake - dt); punch = Math.max(0, punch - dt);
    cheer = Math.max(0, cheer - dt); ouch = Math.max(0, ouch - dt); joy = Math.max(0, joy - dt);
    parts = parts.filter(p => {
      p.vy += (p.shape === 'leaf' ? 420 : 700) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      return (p.t += dt) < p.life;
    });
    fx = fx.filter(f => (f.t += dt) < f.life);
    babies = babies.filter(o => {
      o.t += dt;
      if (o.home) return o.t < o.wait + 0.35;
      if (o.fall === undefined || o.t < o.fall) { // 물에 닿을 때까지 떨어진다
        o.fall = Infinity;
        o.vy += 800 * dt; o.x += o.vx * dt; o.y += o.vy * dt;
        if (o.y > WATER) { o.fall = o.t; spray(o.x, WATER, 5, ['#cdefff', '#fff'], 160); }
      } else o.x -= 34 * dt;
      return o.t < Math.min(9, o.fall + 3);
    });
    if (banner && (banner.t += dt) > 1.2) banner = null;
  }

  function follow(dt) {
    const m = game.m, v = game.vine;
    let to = game.phase === 'fly' ? Math.max(m.x - LEAD - 40, v.x - LEAD) : v.x - LEAD;
    if (game.phase === 'fly' && m.vx < 0) to = Math.min(to, m.x - 120);
    cam += (to - cam) * (1 - Math.exp(-dt * (game.phase === 'splash' ? 2.4 : 4.2)));
  }

  function play(dt) {
    const demo = mode === 'title';
    if (demo) { // 타이틀 뒤에서 혼자 타기
      if (game.phase !== 'swing') plan = null;
      else if (plan === null && Logic.willGrab(game)) plan = game.time + 0.06 + Math.random() * 0.08;
      if (plan !== null && game.time >= plan) { Logic.release(game); plan = null; }
      game.lives = CFG.lives;
    }
    Logic.step(game, dt);
    follow(dt);
    game.events.splice(0).forEach(handle);
    if (!demo) hud();
  }

  function frame(now) {
    const dt = Math.min(1 / 30, (now - last) / 1000 || 0);
    last = now;
    if (mode !== 'paused') {
      time += dt;
      animate(dt);
      if (freeze > 0) freeze -= dt;
      else if (mode === 'over') { if (game.phase === 'splash') game.air = Math.min(CFG.splash * 0.4, game.air + dt); } else play(dt);
    }
    scene();
    requestAnimationFrame(frame);
  }

  /* ---------- 입력: 톡 누르기 · 스페이스 ---------- */
  function tap() {
    if (mode !== 'play' || freeze > 0.2) return;
    Logic.release(game);
  }
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0) return;
    tap();
  });
  document.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => {
    if (e.repeat) { if (e.code === 'Space' && mode === 'play') e.preventDefault(); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
    } else if (mode === 'play' && ['Space', 'ArrowRight', 'ArrowUp', 'Enter'].includes(e.code)) {
      e.preventDefault();
      tap();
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
      Draw.vine(150, -60, 118, 36, 110, { held: true });
      const P = [[143, 116], [163, 126], [184, 132], [206, 132]];
      for (let i = 3; i >= 0; i--) Draw.baby(...P[i], i, { mood, rot: -1.1, t: 0.3 });
      Draw.monkey(118, 36, { mood, rot: 0.1, wave: 1, t: 0.2 });
      Draw.banana(236, 50, 0, 1.3); Draw.banana(62, 60, 0, 1.1);
    });
  }
  function help() {
    Sound.init();
    const PICS = {
      tap: c => { c.scale(0.9, 0.9); Draw.vine(20, -40, 20, 30, 70, {}); Draw.vine(112, -40, 112, 40, 80, {}); Draw.monkey(62, 14, { hang: false, wave: 1, mood: 'happy', rot: 0.2, t: 0.2 }); },
      flip: c => { c.scale(0.9, 0.9); Draw.vine(20, -30, 74, 32, 82, { glow: 1, held: true }); Draw.monkey(74, 32, { mood: 'joy', rot: -0.5, wave: 1, t: 0.2 }); },
      tail: () => { [[66, 100, 3], [54, 78, 2], [44, 56, 1], [38, 33, 0]].forEach(([x, y, k]) => Draw.baby(x, y, k, { mood: 'joy', rot: -0.35, size: 1.2, t: 0.2 })); Draw.heart(88, 36, 10, '#ff8fa3'); },
      croc: c => { c.save(); c.scale(0.72, 0.72); Draw.croc(44, 130, 1, false, 0, 128); c.restore(); Draw.bee(84, 38, 0); },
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
