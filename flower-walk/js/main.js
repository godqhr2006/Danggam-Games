// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic, SKY = 92; // SKY: 하늘과 땅의 경계
  const BEST = 'flower-walk-best', SEEN = 'flower-walk-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], banner = null;
  let freeze = 0, shake = 0, held = null;
  // 강아지의 보이는 자리. warp: 굴을 지나는 중
  const pup = { x: 0, y: 0, hop: 0, look: 0, warp: 0, from: 0, bump: 0, bx: 0, by: 0 };
  const born = []; // 꽃마다 피기 시작한 시각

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

  const music = () => Sound.startMusic(() => Math.min(1.5, 1 + (game.lv - 1) * 0.03) * (game.sun < 10 ? 1.25 : 1));

  function reset() {
    game = Logic.createGame();
    fx = []; parts = []; banner = null; held = null;
    freeze = shake = 0;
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
      $('resultLv').textContent = `레벨 ${ended.lv} · 피운 정원 ${ended.gardens} · 별 ${ended.stars}`;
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

  /* ---------- 칸 자리 ---------- */
  const board = () => game.walk.b;
  function size() { const b = board(); return Math.min(78, 440 / b.w, 500 / b.h); }
  function place(c) { const b = board(), s = size(); return [240 + (c % b.w - (b.w - 1) / 2) * s, 366 + (Math.floor(c / b.w) - (b.h - 1) / 2) * s]; }
  function cellAt(x, y) {
    const b = board(), s = size(), i = Math.floor((x - 240) / s + b.w / 2), j = Math.floor((y - 366) / s + b.h / 2);
    return i < 0 || j < 0 || i >= b.w || j >= b.h ? -1 : j * b.w + i;
  }

  function handle(e) {
    const live = mode === 'play', here = place(Logic.at(game.walk));
    if (live) Sound.play(e);
    switch (e.type) {
      case 'level': banner = { str: '레벨 ' + e.lv, t: 0 }; break;
      case 'garden': born.length = 0; [pup.x, pup.y] = here; pup.warp = 0; if (live) held = null; break;
      case 'step': {
        const [x, y] = place(e.c), n = game.walk.path.length;
        pup.look = Math.sign(x - pup.x); pup.hop = 1;
        born[n - 1] = time; if (e.hole !== undefined) { born[n - 2] = time; born[n - 1] = time + 0.14; pup.warp = 0.3; pup.from = e.c; if (held) held.off = true; } // 굴로 나오면 손가락과 떨어지니 다시 짚게 한다
        spray(x, y, e.key ? 12 : 4, e.key ? ['#fff27a', '#fffdf0'] : [Draw.HUE[(n - 1) % 7], '#fff'], e.key ? 210 : 120, e.key ? 'star' : '');
        if (e.key) popup('철컥!', x, y - 34, '#fff27a', 26, 0.7);
        if (live) buzz(8);
        break;
      }
      case 'back': pup.hop = 0.6; born.length = game.walk.path.length; pup.warp = 0; break;
      case 'bump': { const [x, y] = place(e.c); pup.bump = 0.18; pup.bx = Math.sign(x - here[0]); pup.by = Math.sign(y - here[1]); if (e.why === 'gate') popup('뼈다귀!', x, y - 34, '#fff27a', 22, 0.6); break; }
      case 'stuck': popup('끼잉…', here[0], here[1] - 44, '#cfe6ff', 26, 0.9); if (live) buzz(25); break;
      case 'hint': break;
      case 'dusk': popup('해가 져요!', 240, 150, '#ffb27a', 32, 1.1, true); break;
      case 'bloom': {
        game.walk.path.forEach((c, i) => { if (i % 2) { const [x, y] = place(c); spray(x, y, e.star ? 3 : 2, [Draw.HUE[i % 7], '#fff'], 230); } });
        if (e.star) { popup(e.streak > 1 ? `한붓! ×${Logic.mult(game)}` : '한붓!', 240, 300, '#fff27a', 54, 1.1, true); spray(240, 320, 18, ['#fff27a', '#ffd1dc'], 420, 'star'); } else popup('활짝!', 240, 300, '#ffd1dc', 46, 1.1, true);
        popup('+' + e.points, 240, 350, '#fff', 32, 1.1, true);
        if (e.fast) popup('빠르다!', 240, 390, '#a5e8ff', 26, 1.1, true);
        if (live) { buzz([15, 30, 20]); bump('lives', 'hit'); }
        break;
      }
      case 'over': popup('해가 졌어요', 240, 300, '#ffd1dc', 44, 1.6, true); if (live) finish(); break;
    }
  }

  /* ---------- 장면 ---------- */
  const back = q => { const c = 1.7; return 1 + (c + 1) * Math.pow(q - 1, 3) + c * Math.pow(q - 1, 2); }; // 통통하게 커지기

  function garden() {
    const s = size(), w = game.walk, b = w.b, open = Logic.hasKey(w), cheer = game.phase === 'clear' ? game.t : -1;
    b.need.forEach((n, c) => { const [x, y] = place(c); if (!n) Draw.bush(x, y, s, c * 7 + b.sol.length); else Draw.plot(x, y, s, w.seen[c] >= n); });

    // 지나온 길
    for (let i = 1, line = [place(w.path[0])]; i <= w.path.length; i++) {
      const jump = i < w.path.length && b.hole[w.path[i - 1]] === w.path[i];
      if (i < w.path.length && !jump) { line.push(place(w.path[i])); continue; }
      if (line.length > 1) Draw.stroke(line, s * 0.17, 'rgba(255,253,240,.85)');
      if (jump) line = [place(w.path[i])];
    }
    b.need.forEach((n, c) => {
      if (!n) return;
      const [x, y] = place(c), done = w.seen[c] >= n;
      if (b.hole[c] !== undefined && !done) { Draw.hole(x, y, s, time + c); return; }
      if (done) return;
      if (n === 2) Draw.bud(x, y, s, w.seen[c] === 1, time + c);
      else if (c === b.gate) Draw.gate(x, y, s, open);
      else if (c === b.key) Draw.bone(x, y, s, time);
      else if (b.arrow[c] !== undefined) Draw.arrow(x, y, s, b.arrow[c], true);
      else Draw.sprout(x, y, s);
    });
    const last = {}; w.path.forEach((c, i) => { last[c] = i; });
    for (const c in last) {
      const i = last[c], [x, y] = place(+c);
      if (w.seen[c] < b.need[c]) continue;
      if (b.arrow[c] !== undefined) Draw.arrow(x, y, s, b.arrow[c], false);
      const g = back(clamp((time - (born[i] || 0)) / 0.2, 0.01, 1)), q = cheer < 0 ? 0 : clamp((cheer - i * 0.018) / 0.3, 0, 1);
      Draw.flower(x, y, s, i, g * (0.92 + Math.sin(q * Math.PI) * 0.5), time);
    }
    if (game.hint && game.phase === 'play') {
      const h = Logic.guide(game), [x, y] = place(h.c);
      ctx.globalAlpha = 0.45 + Math.sin(time * 6) * 0.2; Draw.roundBox(x - s / 2 + 2, y - s / 2 + 2, s - 4, s - 4, s * 0.2, h.back ? '#ffd1dc' : '#fff27a', 0); ctx.globalAlpha = 1;
    }

    const k = pup.warp > 0 ? 1 - pup.warp / 0.3 : 1, small = pup.warp > 0 ? Math.abs(k * 2 - 1) : 1, [fx0, fy0] = pup.warp > 0 && k < 0.5 ? place(pup.from) : [pup.x, pup.y];
    const push = Math.sin(clamp(pup.bump / 0.18, 0, 1) * Math.PI) * 9, joy = game.phase === 'clear';
    Draw.dog(fx0 + pup.bx * push, fy0 + pup.by * push - s * 0.06, { size: s / 74 * Math.max(0.05, small), look: pup.look, t: time, tilt: joy ? Math.sin(time * 14) * 0.12 : 0,
      hop: joy ? Math.abs(Math.sin(time * 9)) * 16 : Math.sin(pup.hop * Math.PI) * 13, mood: game.over ? 'sleep' : joy ? 'joy' : game.stuck ? 'cry' : 'idle' });
    if (game.hint && game.phase === 'play') { const [x, y] = place(Logic.guide(game).c); Draw.butterfly(x + 6, y - 20, time, s / 74); }
  }

  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr * view.s);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    const l = -view.x / view.s - 12, t = -view.y / view.s - 6, r = l + W / view.s + 24, b = t + H / view.s + 12, sun = game.sun / CFG.sun;
    Draw.field(l, t, r, b, game.lv, sun, SKY, time);
    // 새 정원은 오른쪽에서 들어오고, 다 핀 정원은 왼쪽으로 나간다
    const far = Math.max(480, W / view.s), e = game.phase === 'enter' ? 1 - Math.pow(1 - clamp(game.t / CFG.enter, 0, 1), 3) : 1, o = game.phase === 'clear' ? clamp((game.t - CFG.clear + 0.3) / 0.3, 0, 1) : 0;
    ctx.save(); ctx.translate((1 - e) * far - o * o * far, 0); garden(); ctx.restore();
    Draw.dusk(l, t, r, b, sun);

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
    const { score, lv, sun, streak } = game;
    const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    if ($('score').textContent !== points(score)) { $('score').textContent = points(score); bump('score', 'bump'); }
    set('lv', 'Lv.' + lv);
    set('lives', streak ? '★ ' + streak : '<i>★</i>');
    $('goalBar').style.width = sun / CFG.sun * 100 + '%';
    $('goalBar').parentNode.classList.toggle('low', sun < 10);
  }

  function animate(dt) {
    const [x, y] = place(Logic.at(game.walk)), k = 1 - Math.exp(-dt * 26);
    if (pup.warp > 0) { pup.warp = Math.max(0, pup.warp - dt); pup.x = x; pup.y = y; }
    pup.x += (x - pup.x) * k; pup.y += (y - pup.y) * k;
    pup.hop = Math.max(0, pup.hop - dt * 6); pup.bump = Math.max(0, pup.bump - dt);
    parts = parts.filter(p => { p.vy += 500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return (p.t += dt) < p.life; });
    fx = fx.filter(f => (f.t += dt) < f.life);
    if (banner && (banner.t += dt) > 1.3) banner = null;
  }

  let demoT = 0;
  function play(dt) {
    const demo = mode === 'title';
    if (demo) { // 타이틀 뒤에서 혼자 걷기
      game.sun = CFG.sun;
      if (game.phase === 'play' && (demoT += dt) > 0.22) { demoT = 0; Logic.step(game, Logic.guide(game).c); }
    }
    Logic.tick(game, dt);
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

  /* ---------- 입력: 강아지 끌기 · 칸 누르기 · 방향키 ---------- */
  const ready = () => mode === 'play' && freeze <= 0 && game.phase === 'play';
  // 손가락이 있는 칸까지 갈 수 있는 만큼 걷는다 (곧은 줄이거나 바로 옆 모퉁이)
  function toward(c) {
    const b = board(), s = game.walk, a = Logic.at(s);
    if (c < 0 || c === a || !b.need[c]) return;
    if (Logic.before(s) === c) { Logic.back(game); return; }
    const dx = c % b.w - a % b.w, dy = Math.floor(c / b.w) - Math.floor(a / b.w);
    if (Math.abs(dx) + Math.abs(dy) === 1) { Logic.step(game, c); return; }
    if (!dx || !dy) { // 곧은 줄: 끝까지 갈 수 있을 때만
      const d = dx ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0, line = [];
      for (let q = a; q !== c;) line.push(q = Logic.beside(b, q, d));
      const n = line.length;
      let k = 0;
      while (k < n && b.hole[line[k]] === undefined && Logic.canStep(s, line[k])) { Logic.push(s, line[k]); k++; }
      const ok = k === n || (k === n - 1 && Logic.canStep(s, line[k]));
      for (let i = 0; i < k; i++) Logic.pop(s);
      if (ok) line.forEach(q => Logic.step(game, q));
      return;
    }
    if (Math.abs(dx) === 1 && Math.abs(dy) === 1) {
      for (const m of [a + dx, a + dy * b.w]) {
        if (!Logic.canStep(s, m) || b.hole[m] !== undefined) continue;
        Logic.push(s, m); const ok = Logic.canStep(s, c); Logic.pop(s);
        if (ok) { Logic.step(game, m); Logic.step(game, c); return; }
      }
    }
  }
  const pos = e => [(e.clientX - view.x) / view.s, (e.clientY - view.y) / view.s];
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0) return;
    const [x, y] = pos(e), c = cellAt(x, y);
    held = { id: e.pointerId, x, y, c, off: false };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 이미 뗀 손가락 */ }
    if (!ready() || c < 0) return;
    const s = game.walk;
    if (s.path.includes(c) && !Logic.canStep(s, c)) Logic.rewind(game, c); else toward(c);
  });
  canvas.addEventListener('pointermove', e => {
    if (!held || e.pointerId !== held.id) return;
    const [x, y] = pos(e), n = Math.max(1, Math.ceil(Math.hypot(x - held.x, y - held.y) / (size() / 4)));
    for (let i = 1; i <= n && !held.off; i++) { // 빨리 그어도 칸을 건너뛰지 않게 촘촘히 본다
      const c = cellAt(held.x + (x - held.x) * i / n, held.y + (y - held.y) * i / n);
      if (c === held.c) continue;
      held.c = c;
      if (ready()) toward(c);
      if (!held) return;
    }
    held.x = x; held.y = y;
  });
  ['pointerup', 'pointercancel'].forEach(n => canvas.addEventListener(n, e => { if (held && e.pointerId === held.id) held = null; }));
  document.addEventListener('contextmenu', e => e.preventDefault());
  const KEY = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
    } else if (mode === 'play' && KEY[e.code] !== undefined) {
      e.preventDefault();
      if (e.repeat || !ready()) return;
      const c = Logic.beside(board(), Logic.at(game.walk), KEY[e.code]);
      if (c >= 0) Logic.step(game, c);
    } else if (mode === 'play' && ['Space', 'Backspace', 'KeyZ'].includes(e.code)) { e.preventDefault(); if (ready()) Logic.back(game); }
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
    Draw.begin(ctx, time, dpr * view.s);
  }
  function picture(cv, mood) {
    sketch(cv, c => {
      c.scale(1.25, 1.25);
      [40, 92, 228, 280].forEach((x, i) => { Draw.plot(x, 108, 52, true); Draw.flower(x, 108, 52, [0, 2, 4, 6][i]); });
      Draw.flower(66, 42, 44, 8); Draw.flower(254, 44, 44, 12);
      Draw.dog(160, 88, { size: 1.55, mood, t: 0.4 });
    });
  }
  function help() {
    Sound.init();
    const PICS = {
      walk: () => { [[30, 30], [82, 30], [82, 82], [30, 82]].forEach(([x, y], i) => { Draw.plot(x, y, 52, i < 3); if (i < 2) Draw.flower(x, y, 50, i * 2); }); Draw.sprout(30, 82, 52); Draw.dog(82, 80, { size: 0.7, look: -1 }); },
      back: () => { [28, 84].forEach(x => Draw.plot(x, 62, 54, true)); Draw.flower(28, 62, 52, 4); Draw.dog(84, 60, { size: 0.72, mood: 'cry' }); Draw.poly([[72, 16], [44, 16], [44, 6], [22, 21], [44, 36], [44, 26], [72, 26]], '#ffd1dc', 4); },
      buds: () => { Draw.bud(30, 54, 60, false, 0); Draw.hole(82, 56, 62, 1); },
      gates: () => { Draw.arrow(32, 34, 60, 1, true); Draw.gate(76, 76, 62, false); },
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
