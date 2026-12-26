// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic;
  const BEST = 'dream-sheep-best', SEEN = 'dream-sheep-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], rings = [], dozes = [], sparks = [], banner = null;
  let freeze = 0, shake = 0, wake = 0, swing = 0, tint = '#ffe14d';
  let line = null;   // 그리는 중인 선 { pid, pts }
  let ghost = [];    // 다 그린 뒤 사라지는 선 { pts, color, t }
  let auto = null, next = null; // 타이틀 뒤에서 저절로 그리는 모양과 다음 모양
  let pend = null;   // 헛손질 뒤 쉬는 동안 그린 모양. 쉬고 나면 쓴다
  let jolt = {};     // 표시가 막 지워진 친구
  let slide = {};    // 겹치지 않게 비켜 둔 말풍선 자리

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

  const near = () => Math.min(999, ...Logic.awake(game).map(Logic.dist));
  const music = () => Sound.startMusic(() => Math.min(1.5, 1 + (game.level - 1) * 0.03) * (near() < 105 ? 1.18 : 1));
  const drop = () => { line = auto = next = pend = null; };

  function reset() {
    game = Logic.createGame();
    fx = []; parts = []; rings = []; dozes = []; sparks = []; ghost = []; jolt = {}; slide = {}; drop();
    freeze = shake = wake = swing = 0;
    banner = { str: 'Lv.1', t: 0 };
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
    drop();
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
    drop();
    Sound.stopMusic();
    const best = readBest(), ended = game;
    if (ended.score > best) writeBest(ended.score);
    setTimeout(() => {
      if (mode !== 'over' || game !== ended) return;
      $('resultScore').textContent = points(ended.score);
      $('resultLv').textContent = `Lv.${ended.level} · 재운 친구 ${ended.slept} · 최고 연속 ${ended.best}`;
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

  const NOISE = { bunny: '챙챙!', chick: '삐약!!', raccoon: '깡깡!', mole: '뿌우!', owl: '찰찰!', boss: '꼬끼오!!' };
  function handle(e) {
    const live = mode === 'play';
    if (live) Sound.play(e);
    switch (e.type) {
      case 'cast': swing = 1; tint = Draw.COLOR[e.mark]; if (e.n > 1) { freeze = Math.max(freeze, 0.03 + Math.min(4, e.n) * 0.012); popup(e.n + '명!', 240, 268, tint, 30 + Math.min(5, e.n) * 5, 0.8, true); } popup('+' + e.points, clamp(e.x, 60, 420), e.y - 20, '#fff27a', 20 + Math.min(4, e.n) * 3, 0.8); if (e.combo > 4 && e.combo % 5 === 0) popup('연속 ' + e.combo, 240, 486, '#fff', 28, 0.9, true); if (live) buzz(8 + e.n * 5); break;
      case 'erase': jolt[e.id] = 0.3; if (!e.depth) spark(e); spray(e.x, e.y - 40, 6, [Draw.COLOR[e.mark], '#fff'], 190); break;
      case 'sleep': if (!e.depth) spark(e); spray(e.x, e.y - 40, 9, [Draw.COLOR[e.mark], '#fff', '#fff27a'], 230, 'star'); if (e.depth) popup(e.depth > 1 ? `하품 ${e.depth}연쇄! +${e.points}` : '+' + e.points, e.x, e.y - 50, '#c9f0ff', 20 + Math.min(4, e.depth) * 4, 1); if (e.kind === 'boss') { freeze = 0.1; popup('대장도 쿨쿨!', 240, 268, '#fff27a', 42, 1.6, true); spray(e.x, e.y, 26, ['#fff27a', '#ffd1dc', '#fff'], 420, 'star'); } if (live) buzz(18); break;
      case 'yawn': dozes.push({ x: e.x, y: e.y, kind: e.kind, t: 0 }); rings.push({ x: e.x, y: e.y, t: 0 }); if (e.n) popup('하~암', e.x, e.y - 34, '#fff', 22, 0.7); break;
      case 'miss': swing = 0.5; tint = '#d9d4e6'; if (live && Logic.awake(game).length) popup('없어요!', 240, 268, '#d9d4e6', 24, 0.5, true); break;
      case 'spawn': if (e.kind === 'boss') banner = { str: '수탉 대장!!', t: 0, bad: true }; else if (e.kind !== 'mole') spray(e.x, e.y + 16, 5, ['#d9d8f7', '#fff'], 120); break;
      case 'call': popup('꼬끼오!!', e.x, e.y + 62, '#ff9fa0', 28, 1, true); break;
      case 'wake': freeze = 0.12; shake = 0.16; wake = 1.1; popup(NOISE[e.kind], 240, 290, '#ff9fa0', 44, 1, true); spray(e.x, e.y, 18, ['#ff8a92', '#ffd24a', '#fff'], 340, 'star'); if (live) { bump('lives', 'hit'); buzz([40, 30, 60]); } break;
      case 'clear': popup('쌔근쌔근…', 240, 262, '#fff27a', 38, 1.7, true); popup('+' + e.points, 240, 300, '#fff', 24, 1.7, true); if (e.heal) { popup('♥ +1', 240, 480, '#ff8a92', 34, 1.7, true); spray(240, 360, 14, ['#ff8a92', '#ffd1dc'], 360, 'heart'); } spray(240, 360, 20, ['#fff27a', '#c9f0ff', '#fff'], 400, 'star'); break;
      case 'level': banner = { str: 'Lv.' + e.level, t: 0 }; break;
      case 'over': popup('으앙!', 240, 262, '#ff9fa0', 50, 1.5, true); if (live) finish(); break;
    }
  }
  // 지팡이에서 친구에게 날아가는 별
  const WAND = [322, 330];
  function spark(e) { sparks.push({ x: e.x, y: e.y, color: Draw.COLOR[e.mark], t: 0 }); }

  /* ---------- 그리기 → 마법 ---------- */
  const path = (m, k = 1, s = 62) => { const P = Draw.PATH[m], seg = (P.length - 1) * k, n = Math.floor(seg), out = P.slice(0, n + 1); if (n < P.length - 1) out.push([P[n][0] + (P[n + 1][0] - P[n][0]) * (seg - n), P[n][1] + (P[n + 1][1] - P[n][1]) * (seg - n)]); return out.map(q => [240 + q[0] * s, 372 + q[1] * s]); };
  function spell(m, pts) {
    let ok = !!m;
    if (m && game.lock > 0) pend = m; else if (m) ok = Logic.cast(game, m) >= 0;
    ghost.push({ pts, color: ok ? Draw.COLOR[m] : '#d9d4e6', t: 0 });
    if (!m && mode === 'play') { Sound.play({ type: 'blur' }); popup('?', ...pts[pts.length - 1], '#d9d4e6', 30, 0.5); }
  }
  function autoDraw(dt) { // 헛손질 뒤 미뤄 둔 모양과 타이틀 시범
    if (pend && !game.lock) { const m = pend; pend = null; Logic.cast(game, m); }
    if (!auto && next && !game.lock) { auto = { m: next, t: 0 }; next = null; }
    if (auto && (auto.t += dt) >= AUTO) { const m = auto.m; auto = null; spell(m, path(m)); }
  }
  const AUTO = 0.3;

  /* ---------- 장면 ---------- */
  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr * view.s);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    if (shake > 0) ctx.translate(Math.sin(time * 70) * shake * 14, 0);
    const l = -view.x / view.s - 12, t = -view.y / view.s - 6, r = l + W / view.s + 24, b = t + H / view.s + 12, over = game.over, close = near() < 105;
    Draw.night(l, t, r, b, time, close);
    rings.forEach(q => Draw.ring(q.x, q.y, CFG.yawnR, q.t / 0.55));
    const list = game.friends.map(f => [f.y, () => {
      if (f.rise > 0) { Draw.mound(f.x, f.y, 1 - f.rise / Logic.KINDS.mole.rise, time); return; }
      const mood = f.yawn >= 0 ? 'yawn' : jolt[f.id] ? 'hit' : 'loud', age = f.age - (Logic.KINDS[f.kind].rise || 0), k = Math.min(1, age / 0.28);
      Draw.friend(f.x, f.y, f.kind, { t: time, id: f.id, mood, grow: (0.3 + 0.7 * k) * (1 + (jolt[f.id] || 0) * 0.4) * (mood === 'yawn' ? 1.1 : 1) });
    }]);
    list.push([CFG.cy + 8, () => { Draw.bed(CFG.cx, CFG.cy, { t: time, wake: Math.min(1, wake), cry: over }); Draw.sheep(300, 356, { t: time, cast: swing, color: tint, mood: over ? 'sad' : game.phase === 'rest' ? 'joy' : wake > 0 ? 'sad' : 'idle' }); }]);
    list.sort((p, q) => p[0] - q[0]).forEach(q => q[1]());
    dozes.forEach(q => Draw.doze(q.x, q.y, q.kind, q.t / 1.3, time));
    bubbles().forEach(([f, x, y]) => Draw.bubble(x, y, f.marks, { hide: Logic.hidden(f), jolt: (jolt[f.id] || 0) * 2, danger: Logic.dist(f) < 105 }));
    sparks.forEach(q => { const k = q.t / 0.16; Draw.star(WAND[0] + (q.x - WAND[0]) * k, WAND[1] + (q.y - 20 - WAND[1]) * k, 11, q.color, 2.5, time * 12); });

    parts.forEach(p => {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      if (p.shape === 'heart') Draw.heart(p.x, p.y, p.r * 1.3, p.color, 1.5);
      else if (p.shape === 'star') Draw.star(p.x, p.y, p.r * 1.5, p.color, 1.5, p.t * 8);
      else Draw.oval(p.x, p.y, p.r, p.r * 0.85, p.color, 1.5, p.r);
    });
    ctx.globalAlpha = 1;
    ghost.forEach(q => Draw.trail(q.pts, q.color, 1 - q.t / 0.3, 13 + q.t * 30));
    if (auto) Draw.trail(path(auto.m, clamp(auto.t / AUTO, 0.05, 1)), Draw.COLOR[auto.m]);
    if (line) Draw.trail(line.pts, Draw.COLOR[Logic.recognize(line.pts)] || '#fff');
    fx.forEach(f => {
      const half = f.str.length * f.size * 0.42; // 화면 밖으로 잘리지 않게
      ctx.globalAlpha = clamp((f.life - f.t) * 5, 0, 1);
      Draw.text(f.str, clamp(f.x, half, Math.max(half, CFG.w - half)), Math.max(70, f.y) - (f.still ? 0 : f.t * 34), f.size * (1 + Math.max(0, 0.12 - f.t) * 4), f.color);
    });
    if (banner) {
      ctx.globalAlpha = clamp((1.3 - banner.t) * 3, 0, 1);
      Draw.text(banner.str, 240, 232, 44 * (1 + Math.max(0, 0.2 - banner.t) * 2), banner.bad ? '#ff9fa0' : '#fff27a');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  // 말풍선 자리: 곰에게 가까운 친구부터 잡고, 겹치면 위나 옆으로 비킨다. 가까운 친구를 맨 위에 그린다
  const HEAD = { boss: 74, chick: 42, mole: 44 };
  const DODGE = [[0, 0]]; for (const d of [20, 38, 56, 76]) for (const [a, b] of [[0, -1], [1, 0], [-1, 0], [0.8, -0.8], [-0.8, -0.8], [0, 1], [0.8, 0.8], [-0.8, 0.8]]) DODGE.push([a * d, b * d]);
  function bubbles() {
    const put = [], out = [], ids = {};
    game.friends.filter(f => f.rise <= 0 && f.marks.length).sort((a, b) => Logic.dist(a) - Logic.dist(b)).forEach(f => {
      const w = Draw.bubbleW(f.marks.length), at = ([a, b]) => [clamp(f.x + a, w / 2 + 6, CFG.w - w / 2 - 6), f.y - (HEAD[f.kind] || 53) + b];
      const free = d => { const [x, y] = at(d); return y > 78 && put.every(q => Math.abs(q[0] - x) > (q[2] + w) / 2 + 2 || Math.abs(q[1] - y) > 36); };
      const old = slide[f.id], to = old && free(old.to) && old.to !== DODGE[0] && !free(DODGE[0]) ? old.to : DODGE.find(free) || DODGE[0], now = old ? old.now.map((v, i) => v + (to[i] - v) * 0.3) : to;
      ids[f.id] = { to, now }; put.push([...at(to), w]); out.push([f, ...at(now)]);
    });
    slide = ids; return out.reverse();
  }
  function hud() {
    const { score, level, lives: left } = game;
    const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    if ($('score').textContent !== points(score)) { $('score').textContent = points(score); bump('score', 'bump'); }
    set('lv', 'Lv.' + level);
    set('lives', '♥'.repeat(left) + '<i>' + '♥'.repeat(CFG.lives - left) + '</i>');
    $('goalBar').style.width = (game.phase === 'rest' ? 1 : clamp(1 - (game.left + game.friends.length) / Logic.quotaAt(level), 0, 1)) * 100 + '%';
  }

  function animate(dt) {
    shake = Math.max(0, shake - dt); wake = Math.max(0, wake - dt); swing = Math.max(0, swing - dt * 3.5);
    for (const id in jolt) if ((jolt[id] -= dt) <= 0) delete jolt[id];
    const age = (list, life) => list.filter(q => (q.t += dt) < life);
    ghost = age(ghost, 0.3); rings = age(rings, 0.55); dozes = age(dozes, 1.3); sparks = age(sparks, 0.16);
    parts = parts.filter(p => { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return (p.t += dt) < p.life; });
    fx = fx.filter(f => (f.t += dt) < f.life);
    if (banner && (banner.t += dt) > 1.3) banner = null;
  }

  // 타이틀 뒤에서 혼자 하기
  let demoT = 0;
  function demo(dt) {
    if (game.over || game.level > 4) { reset(); return; }
    if ((demoT += dt) < 1 || auto) return; demoT = 0;
    const list = Logic.awake(game).filter(f => f.rise <= 0).sort((a, b) => Logic.dist(a) - Logic.dist(b)); if (list.length) next = list[0].marks[0];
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
      if (mode !== 'over') autoDraw(dt); // 잠깐 멈춘 동안에도 그리기는 받는다
      if (freeze > 0) { freeze -= dt; if (mode !== 'over') game.events.splice(0).forEach(handle); } else if (mode !== 'over') play(dt);
    }
    scene();
    requestAnimationFrame(frame);
  }

  /* ---------- 입력: 화면 아무 데나 그리기 ---------- */
  const pos = e => [(e.clientX - view.x) / view.s, (e.clientY - view.y) / view.s];
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0 || line || mode !== 'play') return;
    line = { pid: e.pointerId, pts: [pos(e)] };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 이미 뗀 손가락 */ }
  });
  canvas.addEventListener('pointermove', e => {
    if (!line || e.pointerId !== line.pid) return;
    if (line.pts.length === 1) Sound.play({ type: 'draw' });
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    (list.length ? list : [e]).forEach(q => { const p = pos(q), o = line.pts[line.pts.length - 1]; if (Math.hypot(p[0] - o[0], p[1] - o[1]) > 2.5 && line.pts.length < 600) line.pts.push(p); });
  });
  canvas.addEventListener('pointerup', e => {
    if (!line || e.pointerId !== line.pid) return;
    const { pts } = line; line = null;
    if (mode !== 'play') return;
    const x = pts.map(p => p[0]), y = pts.map(p => p[1]);
    if (Math.hypot(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)) < 34) return; // 톡 누른 것은 그냥 넘긴다
    spell(Logic.recognize(pts), pts);
  });
  const stop = e => { if (line && e.pointerId === line.pid) line = null; };
  canvas.addEventListener('pointercancel', stop);
  canvas.addEventListener('lostpointercapture', stop);
  document.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
      return;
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
      Draw.bed(160, 100, { t: 0.4, cry: !joy }); Draw.sheep(222, 86, { t: 0.2, cast: joy ? 0.5 : 0, color: '#ffe14d', mood: joy ? 'joy' : 'sad' });
      Draw.friend(56, 100, 'bunny', { t: 0.2, mood: joy ? 'yawn' : 'loud' }); Draw.friend(286, 106, 'raccoon', { t: 0.4, mood: joy ? 'yawn' : 'loud', size: 0.9 });
      if (joy) { Draw.mark('Z', 56, 36, 11); Draw.mark('V', 286, 40, 11); }
    });
  }
  function help() {
    Sound.init();
    const mini = (x, y, s, fn) => { const c = Draw.now(); c.save(); c.translate(x, y); c.scale(s, s); fn(); c.restore(); };
    const PICS = {
      draw: () => { mini(28, 74, 0.8, () => { Draw.friend(0, 0, 'bunny', { t: 0.2 }); Draw.bubble(0, -56, ['V']); }); Draw.trail([[62, 32], [82, 78], [102, 32]], Draw.COLOR.V, 1, 8); },
      many: () => { for (const [x, k] of [[30, 'bunny'], [82, 'raccoon']]) mini(x, 76, 0.75, () => { Draw.friend(0, 0, k, { t: 0.2 }); Draw.bubble(0, -58, ['h']); }); },
      yawn: () => { Draw.dot(34, 72, 50, '#d9d8f7'); Draw.ring(34, 72, 62, 0.45); mini(32, 74, 0.85, () => Draw.friend(0, 0, 'bunny', { t: 0.2, mood: 'yawn' })); mini(84, 76, 0.85, () => { Draw.friend(0, 0, 'chick', { t: 0.2, mood: 'hit' }); Draw.star(0, -44, 15, '#fff27a', 3); }); },
      wake: () => { mini(48, 74, 0.75, () => Draw.bed(0, 0, { t: 0.4, cry: true })); mini(88, 28, 0.62, () => Draw.friend(0, 0, 'bunny', { t: 0.2 })); },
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
