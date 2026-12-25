// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic, GY = 488;
  const BEST = 'jump-rope-best', SEEN = 'jump-rope-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], banner = null;
  let freeze = 0, shake = 0, beatN = 0;
  let spots = [];   // 친구마다 { x, up, sq }
  let fallen = []; // 걸린 친구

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

  const music = () => Sound.startMusic();

  const homeX = (i, n) => 240 + (i - (n - 1) / 2) * Math.min(76, 290 / n);
  function reset() {
    game = Logic.createGame();
    fx = []; parts = []; banner = null; fallen = [];
    freeze = shake = beatN = 0;
    spots = game.friends.map((f, i) => ({ x: -80, up: 0, sq: 0, key: f.kind + f.off }));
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
      $('resultLv').textContent = `레벨 ${ended.lv} · 최고 연속 ${ended.bestCombo} · 쌩쌩이 ${ended.doubles}`;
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

  const height = (f, h) => h.h * (34 + 28 * h.len) * (f.kind === 'bear' ? 0.8 : 1);
  const PRAISE = ['좋아!', '폴짝!', '으쌰!', '신난다!'];
  function handle(e) {
    const live = mode === 'play';
    if (live) Sound.play(e);
    switch (e.type) {
      case 'pass':
        freeze = e.perfect ? 0.045 : 0.02; fx = []; // 앞 글자와 겹치지 않게
        spray(240, GY - 6, e.double ? 26 : e.perfect ? 16 : 8, ['#fff', '#fff27a', '#ffd1dc'], e.double ? 420 : 280, e.perfect ? 'star' : '');
        popup(e.double ? '쌩쌩이!!' : e.perfect ? '완벽해!' : PRAISE[e.combo % 4], 240, 196, e.double ? '#ffb3d9' : e.perfect ? '#fff27a' : '#fff', e.double ? 50 : e.perfect ? 42 : 34, 0.65, true);
        popup('+' + e.points, 240, 236, '#ffe9b8', 24, 0.65);
        if (live) buzz(e.double ? [12, 25, 18] : 12);
        break;
      case 'trip':
        fallen = e.who; shake = 0.15;
        popup(e.why === 'bored' ? '심심해…' : '앗, 걸렸다!', 240, 200, '#cfe6ff', 42, 0.95, true);
        e.who.forEach(i => spray(spots[i].x, GY - 20, 8, ['#fff', '#e6d3b0'], 240));
        if (live) { bump('lives', 'hit'); buzz([40, 30, 50]); }
        break;
      case 'heal': popup('♥ 회복!', 240, 280, '#ff9fb0', 32, 1); if (live) bump('lives', 'bump'); break;
      case 'join': {
        const old = spots; // 남은 친구는 제자리에서, 새 친구는 옆에서 온다
        spots = game.friends.map((f, i) => { const k = old.findIndex(s => s && s.key === f.kind + f.off); const s = k >= 0 ? old[k] : { x: i % 2 ? 600 : -120, up: 0, sq: 0, key: f.kind + f.off }; if (k >= 0) old[k] = null; return s; });
        banner = { str: '레벨 ' + e.lv, t: 0 }; fallen = [];
        break;
      }
      case 'over': popup('줄넘기 끝!', 240, 290, '#cfe6ff', 40, 1.5, true); if (live) finish(); break;
    }
  }

  const angle = () => { const r = game.rope; if (!r) return Math.sin(time * 5) * 0.12; const q = r.t / CFG.swing; return q < 1 ? Math.PI * Math.pow(q, 1.35) : Math.PI * (1 + Math.min(1, (r.t - CFG.swing) / CFG.back)); };
  /* ---------- 장면 ---------- */
  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr * view.s);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    if (shake > 0) ctx.translate(Math.sin(time * 70) * shake * 14, 0);
    const l = -view.x / view.s - 12, t = -view.y / view.s - 6;
    Draw.field(l, t, l + W / view.s + 24, t + H / view.s + 12, game.lv, time);
    if (game.combo > 1 && mode !== 'title') { ctx.globalAlpha = 0.9; Draw.text(game.combo + '번 연속', 240, 612, 26, '#fff'); ctx.globalAlpha = 1; }

    const down = game.phase === 'fall' || game.over, a = down ? Math.PI : angle(), front = !down && a > 0.3 && a <= Math.PI + 0.01, hy = 430 - Math.cos(a) * -26;
    const string = () => Draw.rope(66, 414, hy, 226, GY + 3, a, game.combo >= 10 ? '#ffd95a' : '#ff8a92');
    const turner = (name, x, hand) => { Draw.dot(x, GY + 6, 24, 'rgba(80,55,40,.28)', 7); Draw.pic(name, x, GY - 26, 1.2, down ? 0 : Math.sin(a) * 0.08 * (x < 240 ? 1 : -1)); Draw.stroke([[x + (hand > x ? 12 : -12), GY - 20], [hand, hy]], 11); Draw.stroke([[x + (hand > x ? 12 : -12), GY - 20], [hand, hy]], 5, name === 'cat' ? '#ffd9a0' : '#fff'); };
    if (!front) string();
    turner('cat', 36, 66); turner('dog', 444, 414);
    const sit = game.over || (game.phase === 'fall' && game.t < 0.55);
    game.friends.forEach((f, i) => { const s = spots[i], h = Logic.hop(f, game.beat); Draw.jumper(f.kind, s.x, GY, sit ? 0 : s.up, { ok: !sit && h.h > CFG.clear, down: sit && fallen.includes(i), t: time, sq: sit ? 0.06 : s.sq }); });
    if (front) string();

    if (mode !== 'title') { // 기다려 주는 시간
      const p = game.phase === 'play' ? clamp(game.patience, 0, 1) : 1, hot = p < 0.35;
      Draw.roundBox(130 + (hot ? Math.sin(time * 40) * 2 : 0), 566, 220, 20, 10, '#fff', 4);
      if (p > 0.05) Draw.roundBox(130 + (hot ? Math.sin(time * 40) * 2 : 0), 566, 220 * p, 20, 10, hot ? '#ff8a7a' : '#ffd95a', 4);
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
      ctx.globalAlpha = clamp((1.1 - banner.t) * 3, 0, 1);
      Draw.text(banner.str, 240, 112, 44 * (1 + Math.max(0, 0.2 - banner.t) * 2), '#ffb27a');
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
    $('goalBar').style.width = Math.min(1, game.passed / CFG.need) * 100 + '%';
  }

  function animate(dt) {
    shake = Math.max(0, shake - dt);
    spots.forEach((s, i) => { s.x += (homeX(i, spots.length) - s.x) * Math.min(1, dt * 8); s.sq = Math.max(0, s.sq - dt * 1.2); });
    parts = parts.filter(p => { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return (p.t += dt) < p.life; });
    fx = fx.filter(f => (f.t += dt) < f.life);
    if (banner && (banner.t += dt) > 1.1) banner = null;
  }

  // 타이틀 뒤에서 혼자 하기: 닿을 때 가장 높이 떠 있으면 돌린다
  function demo() {
    const at = game.beat + CFG.swing / Logic.unitAt(game.lv);
    if (!game.rope && game.friends.every(f => Logic.hop(f, at).h > 0.55)) Logic.swing(game);
    if (game.lv > 6 || game.over) reset();
  }
  function play(dt) {
    if (mode === 'title') demo();
    Logic.step(game, dt);
    game.events.splice(0).forEach(handle);
    const live = mode === 'play' && game.phase !== 'fall', n = Math.floor(game.beat * 2);
    if (n !== beatN) { beatN = n; if (mode === 'play') Sound.beat(n); }
    game.friends.forEach((f, i) => {
      const s = spots[i], h = Logic.hop(f, game.beat), up = height(f, h);
      if (s.up > 0 && !up) { s.sq = 0.16; if (live) Sound.play({ type: 'land', kind: f.kind }); if (f.kind === 'bear' && game.phase !== 'fall') spray(s.x, GY, 4, ['#e6d3b0', '#fff'], 120); }
      s.up = up;
    });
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

  /* ---------- 입력: 아무 데나 누르기 · 스페이스 ---------- */
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0 || mode !== 'play') return;
    Logic.swing(game);
  });
  document.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
      return;
    }
    if (mode !== 'play' || !['Space', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code)) return;
    e.preventDefault();
    if (!e.repeat) Logic.swing(game);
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
      if (!joy) Draw.rope(30, 290, 90, 10, 140, Math.PI);
      ['rabbit', 'bear', 'frog'].forEach((k, i) => Draw.jumper(k, 92 + i * 68, 136, joy ? [34, 22, 44][i] : 0, { ok: joy, down: !joy && i === 1 }));
      if (joy) Draw.rope(30, 290, 90, 10, 142, Math.PI);
      Draw.pic('cat', 24, 100, 0.95); Draw.pic('dog', 296, 100, 0.95);
    });
  }
  function help() {
    Sound.init();
    const PICS = {
      swing: () => { Draw.jumper('rabbit', 56, 88, 26, { ok: true }); Draw.rope(6, 106, 56, 0, 95, Math.PI); },
      beat: () => { Draw.jumper('frog', 32, 96, 34, { ok: true }); Draw.jumper('squirrel', 82, 96, 0); },
      twice: () => { Draw.jumper('turtle', 56, 70, 14, { ok: true }); Draw.rope(4, 108, 40, 0, 82, Math.PI); Draw.rope(4, 108, 48, 0, 100, Math.PI, '#ffd95a'); },
      trip: () => { Draw.jumper('bear', 56, 88, 0, { down: true }); },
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
