// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic, GUN = [240, 592]; // GUN: 샷건을 든 자리
  const BEST = 'band-shotgun-best', SEEN = 'band-shotgun-help';
  const SONGS = ['딸기 폭주', '냥냥 펑크', '우당탕 블루스', '떡볶이 로큰롤', '콧수염의 비밀', '', '하품 금지', '양말 한 짝'];
  const songName = lv => Logic.songAt(lv).dark ? '정전 콘서트' : SONGS[(lv - 1) % SONGS.length] || '마지막 앵콜';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], flies = [], shotsFx = [], tosses = [], banner = null; // flies: 날아가는 관객, tosses: 날아오는 토마토
  let freeze = 0, shake = 0, kick = 0, beat = 0, dark = 0, stand = 0, splat = {}, ring = null;
  const aim = { x: 240, y: 222, on: false, run: 0 }, keys = {}; // on: 조준 원을 보여 준다(마우스, 키보드)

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

  const music = () => Sound.startMusic(() => ({ lv: game.lv, mood: game.mood / CFG.max, solo: game.solo > 0, off: Object.fromEntries(game.band.map(m => [m.id, m.sulk > 0])) }));

  function reset() {
    game = Logic.createGame();
    fx = []; parts = []; flies = []; shotsFx = []; tosses = []; splat = {}; ring = null;
    freeze = shake = kick = dark = stand = 0;
    Object.assign(aim, { x: 240, y: 222, run: 0 });
    for (const k in keys) delete keys[k];
    hello();
  }
  const hello = () => { banner = { str: `♪ ${songName(game.lv)}`, sub: game.lv + '번째 곡', t: 0 }; };

  function start() {
    Sound.init();
    reset();
    Sound.rewind();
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
    freeze = 0.8; // 다시 볼 틈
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
      $('resultLv').textContent = `${ended.lv}번째 곡 · 날려 보낸 관객 ${ended.hits} · 한 방에 최고 ${ended.big}명`;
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

  const PAPER = ['#ff9ecb', '#8fd6f0', '#fff27a', '#b9f0a0', '#d0b8ff'];
  function handle(e) {
    const live = mode === 'play';
    if (live) Sound.play(e);
    switch (e.type) {
      case 'level': hello(); break;
      case 'shoot': {
        kick = 1; shake = e.solo ? 0.08 : 0.13; ring = { x: e.x, y: e.y, t: 0 };
        const a = Math.atan2(e.y - GUN[1], e.x - GUN[0]), mx = GUN[0] + Math.cos(a) * 78, my = GUN[1] + Math.sin(a) * 78;
        for (let i = 0; i < 7; i++) { const q = i / 6 * Math.PI * 2, d = i ? 46 : 0; shotsFx.push({ x0: mx, y0: my, x1: e.x + Math.cos(q) * d, y1: e.y + Math.sin(q) * d, t: 0 }); }
        spray(mx, my, 10, PAPER, 230, 'paper'); spray(e.x, e.y, 16, PAPER, 320, 'paper');
        if (live) buzz(18); break;
      }
      case 'hit':
        flies.push({ x: e.x, y: e.y, look: e.look, vx: (e.x - 240) * 1.1 + (Math.random() - 0.5) * 160, vy: -620 - Math.random() * 160, rot: 0, vr: (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 5), t: 0 });
        spray(e.x, e.y, 7, ['#fff', '#fff27a'], 260, 'star'); break;
      case 'crack': spray(e.x, e.y - 40, 9, ['#fffdf8', '#f3c98b'], 260, 'paper'); popup('빠직!', e.x, e.y - 62, '#fff', 26, 0.6); break;
      case 'multi':
        freeze = Math.min(0.09, 0.02 + e.n * 0.015);
        popup('+' + e.points.toLocaleString('ko-KR'), e.x, e.y - 30, e.n > 1 ? '#fff27a' : '#fff', 22 + Math.min(5, e.n) * 6, 0.9);
        if (e.n >= 3) popup(e.n >= 5 ? `${e.n}명 싹쓸이!!` : `${e.n}명 한 방에!`, 240, 392, '#ffd1dc', 34 + Math.min(6, e.n) * 4, 1, true);
        if (e.combo >= 5 && e.combo % 5 === 0) popup(e.combo + '연속!', 240, 446, '#c9f2a5', 32, 0.9);
        if (live && e.n > 1) buzz([18, 20, 12 * e.n]);
        break;
      case 'miss': popup('휙~', e.x, e.y, '#e9e3ef', 24, 0.6); break;
      case 'fan': popup('미안…!', e.x, e.y - 34, '#cfe6ff', 32, 1.1); flies.push({ x: e.x, y: e.y, look: e.look, vx: 60, vy: -520, rot: 0, vr: 6, t: 0, sad: true }); bump('lives', 'hit'); break;
      case 'member': popup(e.spy ? '나였어!!' : '우리 편이야!!', e.x, Math.max(120, e.y - 66), '#ff9f7a', 38, 1.3); shake = 0.25; freeze = 0.12; spray(e.x, e.y, 14, ['#ff8a7a', '#fff'], 300, 'star'); bump('lives', 'hit'); if (live) buzz([60, 40, 60]); break;
      case 'solo': popup('샷건 솔로!!', 240, 416, '#fff27a', 64, 1.5, true); spray(240, 500, 40, PAPER, 640, 'star'); shake = 0.3; freeze = 0.15; if (live) buzz([30, 30, 30, 30, 90]); break;
      case 'spread': popup('우~', e.x, e.y - 34, '#d9c2ff', 26, 0.8); break;
      case 'tomato': { const m = game.band[e.at], b = Logic.where(m); tosses.push({ x0: e.x, y0: e.y - 24, id: m.id, x1: b.x, y1: b.y, t: 0 }); break; }
      case 'sign': popup('안 보여!', e.x, e.y - 74, '#ffd1dc', 24, 0.9); bump('lives', 'hit'); break;
      case 'climb': popup('난입이다!', e.x, e.y - 74, '#ff9f7a', 32, 1); break;
      case 'steal': stand = 0.6; popup('마이크 뺏겼다!', 264, 420, '#ff9f7a', 38, 1.2, true); shake = 0.2; bump('lives', 'hit'); if (live) buzz([40, 30, 40]); break;
      case 'clear': popup('앵콜! 앵콜!', 240, 260, '#fff27a', 56, 2, true); popup(`분위기 보너스 +${e.points.toLocaleString('ko-KR')}`, 240, 316, '#fff', 28, 2, true); for (const x of [80, 240, 400]) spray(x, 330, 22, PAPER, 560, 'paper'); if (live) buzz([20, 30, 20, 30, 40]); break;
      case 'over': fx = []; popup('공연 끝…', 240, 300, '#cfe6ff', 52, 1.5, true); if (live) finish(); break;
    }
  }

  /* ---------- 장면 ---------- */
  const spots = () => [[240 + Math.sin(time * 0.9) * 170, 200 + Math.cos(time * 0.7) * 50, 92], [240 + Math.sin(time * 0.6 + 2.4) * 180, 250 + Math.sin(time * 1.1) * 60, 80]];
  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr * view.s);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    if (shake > 0) ctx.translate(Math.sin(time * 70) * shake * 14, 0);
    const l = -view.x / view.s - 12, t = -view.y / view.s - 6, r = l + W / view.s + 24, b = t + H / view.s + 12, sad = game.over;
    Draw.hall(l, t, r, b, game.lv, time, game.mood / CFG.max, beat);

    for (const s of game.seats) {
      if (s.out > 0.25) continue;
      Draw.fan(s.x, s.y, s.look, { kind: s.kind, heat: s.kind ? s.t / s.max : 0, duck: clamp(s.duck * 5, 0, 1), stuck: s.stuck, pop: 1 - s.out * 4, hp: s.hp, t: time, face: sad ? 'sad' : '' });
    }
    flies.forEach(f => { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.scale(1 - f.t * 0.35, 1 - f.t * 0.35); Draw.fan(0, 0, f.look, { t: 0, stuck: true, face: f.sad ? 'sad' : 'dizzy' }); ctx.restore(); });
    Draw.stageFloor(l, r, b, beat);
    Draw.micStand(CFG.mic[0], CFG.mic[1] + 34, stand > 0 ? Math.sin(time * 40) * stand : 0);

    // 무대 위는 아래에 있을수록 앞에 그린다
    const list = game.band.filter(m => m.act !== 'spy').map(m => { const q = Logic.where(m); return { z: q.y + (q.air ? 0 : 44), draw: () => { Draw.member(m.id, q.x, q.y, { act: m.sulk > 0 || sad ? 'sulk' : m.act, rot: q.rot, t: time, stuck: m.sulk > 0 }); if (splat[m.id] > 0) { ctx.globalAlpha = Math.min(1, splat[m.id]); Draw.oval(q.x + 6, q.y - 22, 15, 12, '#ff6a55', 3); Draw.dot(q.x + 14, q.y - 8, 5, '#ff6a55', 10); ctx.globalAlpha = 1; } } }; })
      .concat(game.runs.map(q => ({ z: q.y + 40, draw: () => Draw.runner(q.x, q.y, q.look, { act: q.act, t: time + q.id, k: Math.min(1, q.t / 0.8) }) })));
    list.sort((p, q) => p.z - q.z).forEach(o => o.draw());
    if (dark > 0) {
      Draw.blackout(l, t, r, b, spots(), dark);
      game.seats.forEach(s => { if (s.kind && s.kind !== 'spy' && !s.out) Draw.glare(s.x, s.y); });
      game.runs.forEach(q => Draw.glare(q.x, q.y - 6));
    }
    tosses.forEach(o => { const k = o.t / 0.4; Draw.tomato(o.x0 + (o.x1 - o.x0) * k, o.y0 + (o.y1 - 20 - o.y0) * k - Math.sin(k * Math.PI) * 70, 12 + k * 5, o.t * 14); });

    Draw.drummer(408, 616, time, beat);
    Draw.pianist(44, 606, time, beat, sad);
    const a = Math.atan2(aim.y - GUN[1], aim.x - GUN[0]), p = game.reload > 0 ? 1 - game.reload / CFG.reload : 0;
    shotsFx.forEach(o => { const k = Math.min(1, o.t / 0.09); Draw.plunger(o.x0 + (o.x1 - o.x0) * k, o.y0 + (o.y1 - o.y0) * k, Math.atan2(o.y1 - o.y0, o.x1 - o.x0), 0.75); });
    Draw.bunny(GUN[0], GUN[1], a, { load: game.shells, kick: kick * kick, pump: game.reload > 0 ? Math.sin(clamp((p - 0.3) / 0.5, 0, 1) * Math.PI) : 0, solo: game.solo > 0, t: time });
    // 남은 두 발과 솔로 게이지
    for (let i = 0; i < CFG.shells; i++) Draw.shell(120 + i * 25, 606, game.solo > 0 || i < game.shells, game.solo > 0 ? 1 + Math.sin(time * 16 + i) * 0.1 : 1);
    const h = game.solo > 0 ? game.solo / CFG.solo : game.hype / CFG.hype;
    Draw.roundBox(106, 624, 54, 11, 5, '#fffdf8', 3); if (h > 0.03) Draw.roundBox(107.5, 625.5, 51 * Math.min(1, h), 8, 4, '#ffc93c', 0); Draw.star(100, 629, 10 + (h > 0.7 ? Math.sin(time * 12) * 2 : 0), '#fff27a', 2.6);

    if (ring) { ctx.globalAlpha = clamp(1 - ring.t / 0.25, 0, 1); Draw.sight(ring.x, ring.y, CFG.ring + ring.t * 60, false, time); ctx.globalAlpha = 1; }
    if (aim.on && mode === 'play' && game.phase === 'song') Draw.sight(aim.x, aim.y, CFG.ring, !!Logic.blocker(game, aim.x, aim.y), time);
    parts.forEach(q => {
      ctx.globalAlpha = Math.max(0, 1 - q.t / q.life);
      if (q.shape === 'star') Draw.star(q.x, q.y, q.r * 1.5, q.color, 1.5, q.t * 8);
      else { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.t * 9 + q.r); ctx.scale(1, Math.cos(q.t * 14 + q.r)); ctx.fillStyle = q.color; ctx.fillRect(-q.r, -q.r * 0.6, q.r * 2, q.r * 1.2); ctx.restore(); }
    });
    fx.forEach(f => {
      const half = f.str.length * f.size * 0.42; // 화면 밖으로 잘리지 않게
      ctx.globalAlpha = clamp((f.life - f.t) * 5, 0, 1);
      Draw.text(f.str, clamp(f.x, half, Math.max(half, CFG.w - half)), Math.max(84, f.y) - (f.still ? 0 : f.t * 34), f.size * (1 + Math.max(0, 0.12 - f.t) * 4), f.color);
    });
    if (banner) {
      ctx.globalAlpha = clamp((1.6 - banner.t) * 3, 0, 1);
      Draw.text(banner.sub, 240, 396, 24, '#fff'); Draw.text(banner.str, 240, 440, 46 * (1 + Math.max(0, 0.2 - banner.t) * 2), '#ffb27a');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function hud() {
    const { score, lv, mood } = game;
    if ($('score').textContent !== points(score)) { $('score').textContent = points(score); bump('score', 'bump'); }
    if ($('lv').textContent !== lv + '곡') $('lv').textContent = lv + '곡';
    $('goalBar').style.width = (game.phase === 'song' ? clamp(game.clock / CFG.song, 0, 1) : game.phase === 'clear' ? 1 : 0) * 100 + '%';
    $('moodBar').style.width = mood + '%';
    $('lives').classList.toggle('low', mood < 30);
  }

  const old = (list, dt, life) => list.filter(o => (o.t += dt) < life);
  function animate(dt) {
    shake = Math.max(0, shake - dt); kick = Math.max(0, kick - dt * 6); stand = Math.max(0, stand - dt);
    beat = Math.pow(1 - time * Math.min(190, 132 + game.lv * 4) / 60 % 1, 3);
    dark = clamp(dark + (Logic.songAt(game.lv).dark && game.phase === 'song' ? dt : -dt) * 1.4, 0, 1);
    for (const k in splat) splat[k] -= dt;
    if (ring && (ring.t += dt) > 0.25) ring = null;
    shotsFx = old(shotsFx, dt, 0.13);
    tosses = tosses.filter(o => { if ((o.t += dt) < 0.4) return true; splat[o.id] = 1.6; spray(o.x1, o.y1 - 20, 9, ['#ff6a55', '#ffb0a0'], 230, 'paper'); popup('철퍼덕!', o.x1, o.y1 - 60, '#ff9f7a', 26, 0.7); bump('lives', 'hit'); return false; });
    flies = flies.filter(f => { f.vy += 420 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt; return (f.t += dt) < 1.1; });
    parts = parts.filter(p => { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return (p.t += dt) < p.life; });
    fx = old(fx, dt, 9).filter(f => f.t < f.life);
    if (banner && (banner.t += dt) > 1.6) banner = null;
    if (mode !== 'play') return;
    const x = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), y = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
    if (!x && !y) { aim.run = 0; return; }
    aim.on = true; aim.run = Math.min(1, aim.run + dt * 5); // 살짝 누르면 조금만, 꾹 누르면 빠르게
    const v = (220 + aim.run * 420) * dt / Math.hypot(x, y);
    aim.x = clamp(aim.x + x * v, 20, 460); aim.y = clamp(aim.y + y * v, 120, 500);
  }

  let demoT = 0;
  function play(dt) {
    const demo = mode === 'title';
    if (demo) { // 타이틀 뒤에서 혼자 하기
      game.mood = Math.max(60, game.mood);
      if ((demoT += dt) > 0.9 && !game.reload) { const s = game.runs[0] || Logic.bads(game).find(q => q.t > 1.2 && !Logic.blocker(game, q.x, q.y)); if (s) { demoT = 0; aim.x = s.x; aim.y = s.y; Logic.shoot(game, s.x, s.y); } }
    }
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

  /* ---------- 입력: 누른 곳에 바로 쏘기 · 방향키와 스페이스 ---------- */
  function fire() {
    if (mode !== 'play' || game.phase !== 'song') return;
    Logic.shoot(game, aim.x, aim.y);
    game.events.splice(0).forEach(handle);
    hud();
  }
  function point(e) { aim.x = clamp((e.clientX - view.x) / view.s, 0, CFG.w); aim.y = clamp((e.clientY - view.y) / view.s, 60, 545); }
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0 || mode !== 'play') return;
    aim.on = e.pointerType === 'mouse';
    point(e);
    fire();
  });
  canvas.addEventListener('pointermove', e => { if (mode === 'play' && e.pointerType === 'mouse') { aim.on = true; point(e); } });
  document.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
      return;
    }
    if (mode !== 'play') return;
    if (/^(Arrow|Key[WASD]$)/.test(e.code)) { e.preventDefault(); keys[e.code] = true; }
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) { aim.on = true; fire(); } }
  });
  window.addEventListener('keyup', e => { delete keys[e.code]; });
  window.addEventListener('blur', () => { for (const k in keys) delete keys[k]; });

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
      Draw.fan(48, 88, 1, { kind: mood === 'joy' ? '' : 'boo', heat: 0.4, stuck: mood === 'joy', t: 0.3 });
      Draw.member('vocal', 272, 92, { act: mood === 'joy' ? 'go' : 'sulk', t: 0.2, size: 0.95 });
      Draw.bunny(156, 84, -0.5, { front: true, mood: mood === 'joy' ? '' : 'cry', t: 0 });
    });
  }
  function help() {
    Sound.init();
    const PICS = {
      shoot: () => { Draw.gun(44, 74, -0.75, { s: 0.85 }); Draw.plunger(94, 20, -0.75, 0.6); },
      bad: () => { Draw.fan(34, 48, 0, { kind: 'boo', heat: 0.5 }); Draw.fan(80, 56, 4, { kind: 'tomato', heat: 0.6 }); },
      band: () => { Draw.member('guitar', 50, 62, { act: 'home', t: 0.2 }); Draw.text('!', 96, 34, 44, '#fff27a'); },
      run: () => { Draw.runner(36, 56, 3, { t: 0.1 }); Draw.micStand(92, 100); },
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
  reset(); banner = null;
  picture($('logo'), 'joy');
  requestAnimationFrame(frame);
})();
