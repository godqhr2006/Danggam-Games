// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG, DIR } = Logic, CELL = CFG.cell;
  const BEST = 'train-home-best', SEEN = 'train-home-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], losts = [], banner = null;
  let pop = {}, mood = {}; // 갈림길 찌그러짐, 집 표정
  let freeze = 0, shake = 0, seed = 1, hints = 0, puffT = 0;
  let keys = !!(window.matchMedia && matchMedia('(hover: hover)').matches); // 갈림길 번호를 보여 줄까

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

  const music = () => Sound.startMusic(() => Math.min(1.5, 1 + (game.lv - 1) * 0.035) * (game.lives === 1 ? 1.12 : 1));

  function reset() {
    game = Logic.createGame();
    seed = Math.random() * 100;
    fx = []; parts = []; losts = []; banner = null;
    pop = {}; mood = {};
    freeze = shake = hints = puffT = 0;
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
    freeze = 0.8; // 달리던 중이면 다시 볼 틈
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
      $('resultLv').textContent = `레벨 ${ended.lv} · 집에 간 친구 ${ended.sent} · 최고 연속 ${ended.bestCombo}`;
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

  const mid = c => [CFG.ox + (c.x + 0.5) * CELL, CFG.oy + (c.y + 0.5) * CELL];

  function handle(e) {
    const live = mode === 'play';
    if (live) Sound.play(e);
    const [x, y] = e.x === undefined ? [240, 300] : mid({ x: e.x, y: e.y || 0 });
    switch (e.type) {
      case 'switch':
        pop[Logic.id(e.x, e.y)] = 0.22;
        spray(x, y, 5, ['#fff27a', '#fff'], 120);
        if (live) buzz(12);
        break;
      case 'spawn': if (e.kind === 'express') popup('급행!', x, 66, '#ff9fa0', 24, 0.7); break;
      case 'open': { const c = game.cars.find(q => q.id === e.id); if (c) { const [u, v] = Logic.spot(game, c); spray(u, v, 8, ['#e2b57e', '#fff1cf'], 170); } break; }
      case 'home':
        mood[e.house] = { kind: 'joy', t: 0.9 };
        spray(x, y - 10, e.car === 'gold' ? 22 : 9, e.car === 'gold' ? ['#ffd23c', '#fff'] : ['#ff8fa3', '#fff27a', '#fff'], 210, e.car === 'gold' ? 'star' : 'heart');
        popup('+' + e.points, x, y - 40, e.car === 'gold' ? '#ffd23c' : '#fff', 21 + Math.min(12, e.points / 12), 0.8);
        if (e.combo % 5 === 0) popup(e.combo + '연속!', x, y - 66, '#fff27a', 25 + Math.min(12, e.combo / 3), 1);
        if (live) buzz(e.car === 'gold' ? [20, 30, 40] : 16);
        break;
      case 'wrong':
        mood[e.house] = { kind: 'wow', t: 1.2 };
        losts.push({ x, y, kind: e.kind, t: 0 });
        shake = 0.18; freeze = 0.06;
        popup('여기 아니야!', x, y - 48, '#ff9fa0', 25, 1.1);
        if (live) { bump('lives', 'hit'); buzz([50, 40, 50]); }
        break;
      case 'move': popup('이사 간다!', 240, 330, '#fff27a', 42, 1.2, true); break;
      case 'clear': if (e.clean) { popup('완벽해!', 240, 290, '#ffd1dc', 48, 1.1, true); popup('+' + e.points, 240, 338, '#fff27a', 32, 1.1, true); } break;
      case 'level': banner = { str: '레벨 ' + e.lv + '!', t: 0 }; break;
      case 'over': if (live) finish(); break;
    }
  }

  /* ---------- 장면 ---------- */
  const next = (c, d) => game.map[Logic.id(c.x + DIR[d][0], c.y + DIR[d][1])];
  const cellPts = (c, d, to = 1) => { const n = d === c.way ? 2 : 8; return Array.from({ length: n + 1 }, (_, i) => { const p = Logic.along(c, d, i / n * to); return [p[0], p[1]]; }); };
  // 새로 놓이는 철길이 자란 정도 (0~1). i는 몇 번째 칸인지
  function grown(c, from) {
    if (c.born !== game.lv || game.lv === 1 || game.phase !== 'grow') return 1;
    return clamp((game.t - 0.3 - (c.depth - from) * 0.2) / 0.2, 0, 1);
  }

  function drawTrack(cells, first) {
    const list = [];
    for (const c of cells) {
      if (c.house >= 0) { const k = grown(c, first); if (k) list.push({ pts: cellPts(c, c.way, 0.5 * k), ties: 2 }); continue; }
      const k = grown(c, first);
      if (!k) continue;
      c.outs.map((d, i) => ({ d, i })).sort((a, b) => (a.i === c.on) - (b.i === c.on)).forEach(({ d, i }) => {
        const q = i ? Math.min(k, grown(next(c, d), first + 1)) : k;
        if (q) list.push({ pts: cellPts(c, d, q), off: c.outs.length > 1 && i !== c.on });
      });
    }
    Draw.rails(list);
  }

  function drawTurn(c, first, hint) {
    const k = c.outs.some(d => next(c, d).born === game.lv) && game.lv > 1 && game.phase === 'grow' ? clamp((game.t - 0.1) / 0.25, 0, 1) : 1;
    if (!k) return;
    const [x, y] = mid(c), p = pop[Logic.id(c.x, c.y)] || 0, off = c.outs[1 - c.on];
    Draw.turn(x, y, cellPts(c, c.outs[c.on]), Math.atan2(DIR[off][1], DIR[off][0]), { size: k * (1 + Math.sin(p / 0.22 * Math.PI) * 0.2), no: keys ? c.no : 0, hot: hint ? 1 + Math.sin(time * 9) * 0.6 : 0 });
  }

  function drawHouses(first) {
    const mv = game.phase === 'move' && game.moving, k = mv ? clamp((game.t - 0.25) / (CFG.move - 0.4), 0, 1) : 0, e = k * k * (3 - 2 * k);
    game.houses.map((h, i) => {
      const c = game.map[Logic.id(h.x, h.y)], g = grown(c, first);
      let [x, y] = mid(h), hop = 0, wag = 0;
      if (mv && (i === mv.a || i === mv.b)) {
        const [u, v] = mid(game.houses[i === mv.a ? mv.b : mv.a]);
        hop = Math.sin(e * Math.PI) * 46 + (k ? 0 : Math.abs(Math.sin(game.t * 25)) * 5); wag = Math.sin(game.t * 16) * 0.12;
        x += (u - x) * e; y += (v - y) * e;
      }
      const m = mood[i];
      if (m && m.kind === 'joy') hop += Math.abs(Math.sin(m.t * 10)) * 8 * m.t;
      return { h, x, y, hop, wag, g, top: wag ? 1 : 0, mood: wag ? 'wow' : m ? m.kind : 'idle' };
    }).sort((a, b) => a.top - b.top || a.y - b.y).forEach(o => {
      if (o.g) Draw.house(o.x, o.y, o.h.kind, { mood: o.mood, hop: o.hop, wag: o.wag, t: time, size: o.g < 1 ? o.g * 1.15 : 1 });
    });
  }

  const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7 + seed * 17.3) * 43758.5453; return v - Math.floor(v); };

  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    if (shake > 0) ctx.translate(Math.sin(time * 70) * shake * 14, 0);
    const l = -view.x / view.s - 6, r = l + W / view.s + 12, t = -view.y / view.s - 6, b = t + H / view.s + 12;
    Draw.field(l, t, r, b, game.lv);
    const cells = Logic.cells(game), S = game.start, news = cells.filter(c => c.born === game.lv), first = news.length ? Math.min(...news.map(c => c.depth)) : 0;
    for (let y = Math.floor((t - CFG.oy) / CELL); y * CELL + CFG.oy < b; y++) for (let x = Math.floor((l - CFG.ox) / CELL); x * CELL + CFG.ox < r; x++) {
      const c = x >= 0 && x < CFG.cols && y >= 0 && y < CFG.rows && game.map[Logic.id(x, y)];
      if ((c && grown(c, first)) || (y < 0 && y > -3 && Math.abs(x - S.x) < 2)) continue;
      const [u, v] = mid({ x, y });
      Draw.deco(u, v, hash(x, y), game.lv, time);
    }
    drawTrack(cells, first);
    const tip = mode === 'play' && game.lv === 1 && hints < 3 ? Logic.advice(game, 1.7) : null;
    const J = Logic.junctions(game);
    J.forEach(c => drawTurn(c, first, tip && c.x === tip.x && c.y === tip.y));
    drawHouses(first);
    parts.forEach(p => { if (p.smoke) { ctx.globalAlpha = Math.max(0, 1 - p.t / p.life) * 0.75; Draw.dot(p.x, p.y, p.r * (0.6 + p.t * 1.6), '#fff'); } });
    ctx.globalAlpha = 1;
    const riders = game.cars.map(c => ({ c, p: Logic.spot(game, c) })).sort((a, q) => a.p[1] - q.p[1]);
    riders.forEach(({ c, p }) => {
      const cell = game.map[c.at], into = cell.house >= 0 ? clamp(c.k / 0.42, 0, 1) : 0;
      Draw.car(p[0], p[1], p[2], game.houses[c.home].kind, { type: c.type, open: c.open, nap: c.nap > 0 ? 1 : 0, t: time + c.id, size: 0.93 - into * 0.4, mood: game.phase === 'move' ? 'wow' : into ? 'joy' : 'idle' });
    });
    const [sx] = mid(S);
    Draw.tunnel(sx, CFG.oy - 12, time);
    losts.forEach(o => { const k = o.t / 1.3; ctx.globalAlpha = clamp((1 - k) * 3, 0, 1); Draw.face(o.x + Math.sin(o.t * 9) * 5, o.y - 26 - Math.sin(Math.min(1, k * 2) * Math.PI / 2) * 26, o.kind, { mood: 'cry', size: 0.62, t: o.t }); ctx.globalAlpha = 1; });
    if (tip) { const [x, y] = mid(tip); Draw.hand(x + 6, y + 8 + Math.abs(Math.sin(time * 6)) * 9); }

    parts.forEach(p => {
      if (p.smoke) return;
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      if (p.shape === 'heart') Draw.heart(p.x, p.y, p.r * 1.3, p.color, 1.5);
      else if (p.shape === 'star') Draw.star(p.x, p.y, p.r * 1.5, p.color, 1.5, p.t * 8);
      else Draw.oval(p.x, p.y, p.r, p.r * 0.85, p.color, 1.5, p.r);
    });
    fx.forEach(f => {
      const half = f.str.length * f.size * 0.42; // 화면 밖으로 잘리지 않게
      ctx.globalAlpha = clamp((f.life - f.t) * 5, 0, 1);
      Draw.text(f.str, clamp(f.x, half, CFG.w - half), Math.max(70, f.y) - (f.still ? 0 : f.t * 34), f.size * (1 + Math.max(0, 0.12 - f.t) * 4), f.color);
    });
    if (banner) {
      ctx.globalAlpha = clamp((1.4 - banner.t) * 3, 0, 1);
      Draw.text(banner.str, 240, 200, 52 * (1 + Math.max(0, 0.2 - banner.t) * 2), '#ffb27a');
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
    $('goalBar').style.width = (game.phase === 'grow' ? 0 : clamp((n - game.left - game.cars.length) / n, 0, 1) * 100) + '%';
  }

  function animate(dt) {
    shake = Math.max(0, shake - dt);
    for (const k in pop) if ((pop[k] -= dt) <= 0) delete pop[k];
    for (const k in mood) if ((mood[k].t -= dt) <= 0) delete mood[k];
    parts = parts.filter(p => {
      if (!p.smoke) p.vy += 700 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      return (p.t += dt) < p.life;
    });
    fx = fx.filter(f => (f.t += dt) < f.life);
    losts = losts.filter(o => (o.t += dt) < 1.3);
    if (banner && (banner.t += dt) > 1.4) banner = null;
  }

  function smoke(dt) { // 달리는 기차는 뒤로 연기를 남긴다
    if (game.phase !== 'play' || (puffT += dt) < 0.22) return;
    puffT = 0;
    game.cars.forEach(c => {
      if (c.k < 0 || c.nap > 0) return;
      const [x, y, a] = Logic.spot(game, c);
      parts.push({ smoke: true, x: x - Math.cos(a) * 24, y: y - Math.sin(a) * 24 - 6, vx: 0, vy: -16, r: 5 + Math.random() * 3, t: 0, life: 0.55 });
    });
  }

  function play(dt) {
    const demo = mode === 'title';
    if (demo) { // 타이틀 뒤에서 혼자 하기
      const a = Logic.advice(game, 0.9);
      if (a) Logic.toggle(game, a.x, a.y);
      game.lives = CFG.lives;
    }
    Logic.step(game, dt);
    smoke(dt);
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

  /* ---------- 입력: 갈림길 누르기 · 숫자 키 ---------- */
  function flip(c) { // 멈춘 동안에도 미리 바꿔 둘 수 있다
    if (!c || mode !== 'play') return;
    const a = game.lv === 1 && Logic.advice(game, 1.7);
    if (a && a.x === c.x && a.y === c.y) hints++;
    Logic.toggle(game, c.x, c.y);
  }
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0) return;
    flip(Logic.near(game, (e.clientX - view.x) / view.s, (e.clientY - view.y) / view.s));
  });
  document.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => {
    if (e.repeat) return;
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
    } else if (n && mode === 'play') {
      keys = true;
      flip(Logic.junctions(game).find(c => c.no === +n[1]));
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
      c.scale(1.3, 1.3);
      Draw.rails([{ pts: [[-20, 112], [330, 112]], ties: 17 }]);
      Draw.house(262, 96, 'chick', { mood, size: 1.25 });
      ['rabbit', 'pig', 'frog'].forEach((k, i) => Draw.car(48 + i * 66, 110, 0, k, { mood, t: i, size: 1.12 }));
      [[84, 34, 9], [104, 22, 12], [132, 14, 8]].forEach(([x, y, r]) => Draw.oval(x, y, r, r * 0.85, '#fff', 3, r));
    });
  }
  function help() {
    Sound.init();
    const PICS = {
      tap: () => { Draw.rails([{ pts: [[52, 52], [52, 120]], off: true }, { pts: [[52, -10], [52, 52], [120, 52]], ties: 6 }]); Draw.turn(52, 50, [[52, 14], [58, 40], [90, 50]], Math.PI / 2); Draw.hand(66, 56, 0.9); },
      home: () => { Draw.rails([{ pts: [[-10, 78], [76, 78]] }]); Draw.house(80, 56, 'frog', { mood: 'joy' }); Draw.car(26, 78, 0, 'frog', { mood: 'joy', t: 0.1, size: 0.9 }); },
      kinds: () => { Draw.car(34, 30, 0, 'cat', { type: 'express', t: 0.1, size: 0.86 }); Draw.car(80, 60, 0, 'cat', { type: 'box', open: false, size: 0.86 }); Draw.car(32, 92, 0, 'pig', { type: 'gold', mood: 'joy', size: 0.86 }); },
      grow: () => { Draw.house(32, 74, 'penguin', { wag: -0.1, mood: 'wow', hop: 12, size: 0.9 }); Draw.house(82, 48, 'bear', { wag: 0.1, mood: 'wow', hop: 8, size: 0.9 }); },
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
