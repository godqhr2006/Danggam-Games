// 게임 루프, 이벤트 재생, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const BEST = 'cat-box-best', SEEN = 'cat-box-help';
  const DIRS = Logic.DIRS;
  let N = Logic.levelAt(1).size;     // 화면 속 상자 한 변의 칸 수
  const swell = { from: N, t: 1 };   // 상자가 커지는 연출 (t가 1이면 끝)

  let game = Logic.createGame();
  let mode = 'title'; // title | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = {};

  // 로직은 한 수를 즉시 끝까지 계산한다. 화면은 그 이벤트를 하나씩 천천히 재생한다
  let queue = [], wait = 0, pending = null;
  const actors = new Map(); // 조각 id → 화면 속 조각
  let leavers = [], fx = [], parts = [], banner = null;
  let shown = 0, freed = 0, lv = 1, crowd = 0, streak = 0, flash = 0;
  const lean = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, hold: 0 }; // 상자 기울기 (용수철)

  const readBest = () => { try { return +localStorage.getItem(BEST) || 0; } catch (e) { return 0; } };
  const writeBest = v => { try { localStorage.setItem(BEST, v); } catch (e) { /* 저장 불가 환경 */ } };
  const points = v => v.toLocaleString('ko-KR') + '점';

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.clear();
    layout();
  }

  function layout() {
    const flat = H < 520 && W > H;
    const top = flat ? 40 : 124, bottom = flat ? 40 : 60;
    const b = Math.max(150, Math.min(W - 64, H - top - bottom, 620));
    const y = top + (H - top - bottom) / 2 - (flat ? 0 : Math.min(30, (H - top - bottom - b) / 5));
    view = { s: b / N, b, x: W / 2, y, floor: Math.min(H - 40, y + b * 0.3) };
  }

  const cellX = at => (at % N + 0.5) * view.s - view.b / 2;
  const cellY = at => (Math.floor(at / N) + 0.5) * view.s - view.b / 2;
  const toScreen = at => [view.x + cellX(at), view.y + cellY(at)];

  function put(p, at) {
    const a = { id: p.id, type: p.type, kind: p.kind, col: at % N, row: Math.floor(at / N), move: null, squash: 0, dir: [0, 1], pop: 0, grow: 0 };
    actors.set(p.id, a);
    return a;
  }

  // from에서 to까지. 벽 쪽으로 갈수록 빨라진다
  function go(a, to, delay = 0) {
    const col = to % N, row = Math.floor(to / N), dist = Math.abs(col - a.col) + Math.abs(row - a.row);
    a.move = { c0: a.col, r0: a.row, c1: col, r1: row, t: -delay, dur: 0.09 + 0.03 * dist };
    return delay + a.move.dur;
  }

  /* ---------- 흐름 ---------- */
  function show(name) {
    ['notes', 'title', 'help', 'pause', 'result'].forEach(id => $(id).hidden = id !== name);
  }

  const music = () => Sound.startMusic(() => (crowd >= Logic.CFG.crowd ? 1.4 : 1) * Math.min(1.35, 1 + (lv - 1) * 0.04));

  function start() {
    Sound.init();
    game = Logic.createGame();
    N = game.size; swell.t = 1;
    layout();
    mode = 'play';
    queue = []; wait = 0; pending = null; swipe = null; leavers = []; fx = []; parts = []; banner = null;
    shown = freed = streak = flash = 0; lv = 1; crowd = Logic.fill(game);
    Object.assign(lean, { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, hold: 0 });
    actors.clear();
    game.grid.forEach((p, i) => { if (p) put(p, i).grow = 0.25; });
    show(null);
    $('hud').hidden = false;
    hud();
    music();
  }

  function pause() {
    if (mode !== 'play') return;
    mode = 'paused';
    swipe = null; pending = null;
    Sound.stopMusic();
    show('pause');
    $('resume').focus();
  }

  function resume() {
    Sound.init();
    mode = 'play';
    show(null);
    music();
  }

  function finish() {
    mode = 'over';
    pending = null; swipe = null;
    shown = game.score; hud();
    Sound.stopMusic();
    const best = readBest(), ended = game;
    if (shown > best) writeBest(shown);
    popup('꽉 찼다!', view.x, view.y, '#ff8a95', 50, 1.6);
    setTimeout(() => {
      if (mode !== 'over' || game !== ended) return;
      $('resultScore').textContent = points(ended.score);
      $('resultLv').textContent = `레벨 ${ended.lv} · 냥이 ${ended.freed}마리`;
      $('resultBest').textContent = ended.score > best ? '✨ 최고 기록 ✨' : '최고 ' + points(best);
      picture($('resultArt'), ended.score > best ? 'joy' : 'squish');
      show('result');
      $('again').focus();
    }, 1500);
  }

  /* ---------- 이벤트 → 연출 ---------- */
  function popup(str, x, y, color, size = 28, life = 0.9, tag) {
    if (tag) fx = fx.filter(f => f.tag !== tag); // 같은 자리의 글자는 새것만 남긴다
    fx.push({ str, x, y, color, size, life, tag, t: 0 });
  }

  function spray(x, y, n, colors, power, hearts) {
    if (parts.length > 220) n = Math.ceil(n / 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.35 + Math.random()) * power;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.5, heart: hearts && i % 2 === 0,
        r: 3 + Math.random() * 5, color: colors[i % colors.length], t: 0, life: 0.35 + Math.random() * 0.35 });
    }
  }

  function buzz(ms) {
    if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(ms);
  }

  // 이벤트 하나를 보여 주고, 다음 이벤트까지 기다릴 시간을 돌려준다
  function handle(e) {
    if (e.type !== 'pop') Sound.play(e);
    const at = e.at === undefined ? null : toScreen(e.at);
    switch (e.type) {
      case 'tilt':
        lean.tx = DIRS[e.dir][0]; lean.ty = DIRS[e.dir][1]; lean.hold = 0.28;
        return 0;
      case 'bump':
        lean.vx += DIRS[e.dir][0] * 5; lean.vy += DIRS[e.dir][1] * 5;
        actors.forEach(a => { if (a.type !== 'sleepy') { a.squash = 0.12; a.dir = DIRS[e.dir]; } });
        return 0.08;
      case 'slide': {
        let t = 0;
        e.moves.forEach(m => {
          const a = actors.get(m.id);
          a.dir = DIRS[e.dir];
          t = Math.max(t, go(a, m.to));
        });
        landing = Math.max(landing, e.moves.length);
        return t + 0.03;
      }
      case 'enter': {
        let t = 0;
        const [dx, dy] = DIRS[e.dir];
        e.cats.forEach((c, i) => {
          const a = put({ id: c.id, type: c.cat, kind: c.kind }, c.at);
          // 기울인 반대쪽 상자 밖에서 출발
          const from = dx + dy > 0 ? -1.3 : N + 0.3;
          if (dx) { a.col = from; a.row = c.lane; } else { a.row = from; a.col = c.lane; }
          a.dir = [dx, dy];
          t = Math.max(t, go(a, c.at, i * 0.025 + c.wait * 0.08));
        });
        landing = Math.max(landing, e.cats.length);
        return t + 0.03;
      }
      case 'pop': return pop(e);
      case 'open':
      case 'wake': {
        const a = actors.get(e.id);
        a.type = 'cat'; a.grow = 0.25;
        spray(at[0], at[1], 10, e.type === 'open' ? ['#d9a066', '#fff0c4'] : ['#c7a7ee', '#fff'], 200);
        popup(e.type === 'open' ? '짠!' : '냥?!', at[0], at[1] - view.s * 0.4, '#fff', 22);
        return 0;
      }
      case 'gift':
        put({ id: e.id, type: 'churu', kind: -1 }, e.at).grow = 0.35;
        spray(at[0], at[1], 14, ['#fff27a', '#ff7fa0', '#fff'], 260);
        popup('츄르!', at[0], at[1] - view.s * 0.5, '#fff27a', 30);
        return 0.12;
      case 'clear':
        shown += e.gain;
        popup('싹쓸이!', view.x, view.y, '#fff27a', 58, 1.3);
        popup('+' + points(e.gain), view.x, view.y + 50, '#fff', 28, 1.3);
        spray(view.x, view.y, 60, ['#fff27a', '#ff9fb2', '#8cc4ee', '#8fd98a'], 520, true);
        buzz(80); hud();
        return 0.5;
      case 'grow':
        swell.from = e.from; swell.t = 0;
        N = e.size;
        Draw.clear();
        layout();
        actors.forEach(a => { a.grow = 0.3; });
        spray(view.x, view.y, 30, ['#d9a066', '#fff0c4', '#fff27a'], 480);
        buzz(60);
        return 0.45;
      case 'level':
        lv = e.lv;
        banner = { lv, t: 0 };
        return 0;
      case 'end':
        streak = e.streak; crowd = e.fill; shown = e.score; freed = e.freed;
        if (streak >= 3) popup(streak + '번 연속!', view.x, view.y + view.b / 2 - 20, '#ff9fb2', 22 + Math.min(streak, 10) * 1.6, 0.9, 'streak');
        hud();
        return 0;
      case 'over': finish(); return 0;
    }
    return 0;
  }

  function pop(e) {
    let x = 0, y = 0;
    const n = e.cats.length;
    if (e.churu) {
      const c = actors.get(e.churu.id), p = toScreen(e.churu.at);
      Sound.play({ type: 'churu' });
      actors.delete(c.id);
      spray(p[0], p[1], 20, ['#fff27a', '#ff7fa0', '#fff'], 360);
      popup('츄르다!!', view.x, view.y - view.b * 0.2, '#fff27a', 46, 1.1, 'churu');
      flash = 0.18;
    }
    Sound.play(Object.assign({ streak }, e));
    e.cats.forEach((c, i) => {
      const a = actors.get(c.id), p = toScreen(c.at);
      actors.delete(c.id);
      x += p[0] / n; y += p[1] / n;
      // 잠깐 활짝 웃고, 상자 밖으로 폴짝
      leavers.push({ kind: a.kind, x: p[0], y: p[1], t: -i * 0.018, vx: (Math.random() - 0.5) * 260 + (p[0] - view.x) * 0.9, vy: -430 - Math.random() * 190, spin: (Math.random() - 0.5) * 5 });
      spray(p[0], p[1], n > 8 ? 4 : 7, [Draw.COATS[a.kind].body, '#ff7d9c', '#fff'], 230, true);
    });
    shown += e.gain; freed += n;
    popup('+' + e.gain, x, y, '#fff', 22 + Math.min(n, 10) * 1.5);
    if (e.chain >= 2) popup(e.chain + '연쇄!', view.x, view.y - view.b * 0.5 + 20, '#fff27a', 32 + Math.min(e.chain, 6) * 5, 1, 'chain');
    else if (n >= 5 && !e.churu) popup('우르르!', view.x, view.y - view.b * 0.5 + 20, '#ffb27a', 38, 1, 'chain');
    lean.vy += Math.min(4, n * 0.5);
    buzz(Math.min(90, 10 + n * 6 + e.chain * 8));
    hud();
    const el = $('score');
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    // 큰 건 조금 더 오래 보여 준다. 같은 연쇄의 다른 무리는 동시에 나간다
    const twin = queue.find(q => q.type === 'pop' || q.type === 'slide' || q.type === 'enter');
    return twin && twin.type === 'pop' && twin.chain === e.chain ? 0 : e.churu ? 0.42 : n >= 5 || e.chain >= 3 ? 0.3 : 0.2;
  }

  let landing = 0;
  function play(dt) {
    wait -= dt;
    while (wait <= 0 && queue.length) {
      if (landing) { Sound.play({ type: 'land', n: landing }); lean.vx += lean.tx * 2.5; lean.vy += lean.ty * 2.5; landing = 0; }
      wait = Math.max(0, handle(queue.shift()));
      if (mode === 'over') return;
    }
    if (wait <= 0 && !queue.length && pending) {
      const dir = pending;
      pending = null;
      act(dir);
    }
  }

  function act(dir) {
    Logic.tilt(game, dir);
    queue.push(...game.events.splice(0));
  }

  function press(dir) {
    if (mode !== 'play' || game.over) return;
    if (queue.length || wait > 0) pending = dir; // 연출 중이면 하나만 기억하고 빨리 감는다
    else act(dir);
  }

  /* ---------- 장면 ---------- */
  function moodOf(a) {
    if (a.squash > 0) return 'squish';
    if (a.move) return 'wow';
    if (mode === 'over' || crowd >= 0.88) return 'scared';
    if (crowd >= Logic.CFG.crowd && a.id % 2) return 'scared';
    return (time * 0.9 + a.id * 0.37) % 3.2 < 0.12 ? 'blink' : 'idle';
  }

  function drawActor(a) {
    const s = view.s, q = a.squash > 0 ? Math.sin(Math.min(1, a.squash / 0.18) * Math.PI) * 0.2 : 0;
    const g = a.grow > 0 ? 1 + Math.sin(a.grow / 0.3 * Math.PI) * 0.2 : 1;
    const [dx, dy] = a.dir;
    const breathe = a.type === 'sleepy' ? Math.sin(time * 2.4 + a.id) * 0.03 : 0;
    const quake = crowd >= 0.88 && a.type === 'cat' ? Math.sin(time * 45 + a.id) * 1 : 0;
    const x = (a.col + 0.5) * s - view.b / 2 + quake, y = (a.row + 0.5) * s - view.b / 2;
    Draw.piece(a, x, y, s, { mood: moodOf(a), ax: dx, ay: a.type === 'sleepy' ? 1 : dy,
      sx: g * (dx ? 1 - q : 1 + q * 0.6), sy: g * (dy ? 1 - q : 1 + q * 0.6) + breathe,
      rot: a.type === 'churu' ? Math.sin(time * 5) * 0.12 : 0 });
    if (a.type === 'sleepy') {
      const k = (time * 0.7 + a.id * 0.3) % 1;
      ctx.globalAlpha = 1 - k;
      Draw.text('z', x + s * (0.28 + k * 0.15), y - s * (0.3 + k * 0.35), s * 0.26, '#fff');
      ctx.globalAlpha = 1;
    }
  }

  function drawHint() {
    // 첫 수를 두기 전까지 앞발이 미는 시늉을 한다
    const k = (time % 1.5) / 1.5, right = Math.floor(time / 1.5) % 2 === 0;
    const e = Math.min(1, k * 1.6), d = (e * e * (3 - 2 * e) - 0.5) * view.b * 0.55 * (right ? 1 : -1);
    ctx.globalAlpha = Math.min(1, Math.max(0, (1 - k) * 4), k * 6);
    Draw.paw(view.x + d, view.y + view.b * 0.2, 25);
    ctx.globalAlpha = 1;
  }

  function scene() {
    const danger = mode !== 'title' && crowd >= Logic.CFG.crowd;
    Draw.begin(ctx, time, dpr);
    Draw.background(W, H, view.floor, danger);
    if (mode === 'title') return;
    ctx.save();
    ctx.translate(view.x + lean.x * 9, view.y + lean.y * 9);
    ctx.rotate(lean.x * 0.035);
    ctx.scale(1 - Math.abs(lean.x) * 0.012, 1 - Math.abs(lean.y) * 0.025);
    if (swell.t < 1) { // 커지기 직전 크기에서 시작해, 새 줄까지 보이도록 줄어든다
      const e = 1 - Math.pow(1 - swell.t, 3), k = 1 + (N / swell.from - 1) * (1 - e) - Math.sin(swell.t * Math.PI) * 0.04;
      ctx.translate(-view.b / 2, -view.b / 2); // 냥이들이 있던 왼쪽 위를 붙잡고
      ctx.scale(k, k);
      ctx.translate(view.b / 2, view.b / 2);
    }
    Draw.carton(view.b, N, danger, Math.min(34, view.b * 0.09));
    const list = [...actors.values()];
    list.sort((a, b) => a.row - b.row);
    list.forEach(drawActor);
    ctx.restore();

    leavers.forEach(l => {
      const t = Math.max(0, l.t), pre = Math.min(1, t / 0.12);
      ctx.globalAlpha = Math.max(0, Math.min(1, (1.05 - t) * 4));
      Draw.piece({ type: 'cat', kind: l.kind }, l.x, l.y, view.s, { mood: 'joy', sx: 1 + pre * 0.16, sy: 1 + pre * 0.16, rot: l.rot || 0 });
    });
    parts.forEach(p => {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      if (p.heart) Draw.heart(p.x, p.y, p.r * 1.2, '#ff7d9c', 1.5);
      else Draw.oval(p.x, p.y, p.r, p.r * 0.85, p.color, 1.5, p.r);
    });
    ctx.globalAlpha = 1;
    if (mode === 'play' && game.turns === 0 && !queue.length) drawHint();
    fx.forEach(f => {
      ctx.globalAlpha = Math.max(0, Math.min(1, (f.life - f.t) * 4));
      Draw.text(f.str, f.x, f.y - f.t * 38, f.size * (1 + Math.max(0, 0.12 - f.t) * 4), f.color);
    });
    ctx.globalAlpha = 1;
    if (banner) {
      const grow = 1 + Math.max(0, 0.2 - banner.t) * 2;
      ctx.globalAlpha = Math.max(0, Math.min(1, (1.8 - banner.t) * 3));
      Draw.text('레벨 ' + banner.lv + '!', view.x, view.y - view.b * 0.08, 52 * grow, '#fff27a');
      ctx.globalAlpha = 1;
    }
    if (flash > 0) { ctx.fillStyle = `rgba(255,248,200,${flash})`; ctx.fillRect(0, 0, W, H); }
  }

  function hud() {
    $('score').textContent = points(shown);
    $('lv').textContent = 'Lv.' + lv;
    const from = Logic.levelAt(lv).goal, to = Logic.levelAt(lv + 1).goal;
    $('goalBar').style.width = Math.max(0, Math.min(1, (freed - from) / (to - from))) * 100 + '%';
  }

  function animate(dt, fast) {
    swell.t = Math.min(1, swell.t + dt / 0.45);
    // 상자 기울기: 용수철처럼 돌아온다
    if ((lean.hold -= dt) <= 0) lean.tx = lean.ty = 0;
    for (const k of ['x', 'y']) {
      lean['v' + k] += ((lean['t' + k] - lean[k]) * 260 - lean['v' + k] * 20) * dt;
      lean[k] = Math.max(-1.6, Math.min(1.6, lean[k] + lean['v' + k] * dt));
    }
    actors.forEach(a => {
      a.grow = Math.max(0, a.grow - dt);
      a.squash = Math.max(0, a.squash - dt);
      const m = a.move;
      if (!m) return;
      m.t += fast;
      const k = Math.max(0, Math.min(1, m.t / m.dur)), e = k * k;
      a.col = m.c0 + (m.c1 - m.c0) * e;
      a.row = m.r0 + (m.r1 - m.r0) * e;
      if (k === 1) { a.move = null; a.squash = 0.18; }
    });
    leavers = leavers.filter(l => {
      if ((l.t += dt) > 0.12) {
        l.vy += 1500 * dt;
        l.x += l.vx * dt; l.y += l.vy * dt;
        l.rot = (l.rot || 0) + l.spin * dt;
      }
      return l.t < 1.05;
    });
    parts = parts.filter(p => {
      p.vy += 900 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      return (p.t += dt) < p.life;
    });
    fx = fx.filter(f => (f.t += dt) < f.life);
    if (banner && (banner.t += dt) > 1.8) banner = null;
    flash = Math.max(0, flash - dt * 1.4);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (mode !== 'paused') {
      time += dt;
      const fast = dt * (pending ? 2.5 : 1);
      animate(dt, fast);
      if (mode === 'play') play(fast);
    }
    scene();
    requestAnimationFrame(frame);
  }

  /* ---------- 입력: 밀기 + 방향키 ---------- */
  let swipe = null;
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (mode !== 'play' || swipe) return;
    canvas.setPointerCapture(e.pointerId);
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, done: false };
  });
  canvas.addEventListener('pointermove', e => {
    if (!swipe || swipe.id !== e.pointerId || swipe.done) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y, ax = Math.abs(dx), ay = Math.abs(dy);
    const far = Math.max(ax, ay);
    // 방향이 분명해지는 순간 바로 기울인다. 한 번 밀 때 한 번만
    if (far < 22 || (far < 44 && Math.min(ax, ay) > far * 0.75)) return;
    swipe.done = true;
    press(ax > ay ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  });
  ['pointerup', 'pointercancel'].forEach(type => canvas.addEventListener(type, e => { if (swipe && swipe.id === e.pointerId) swipe = null; }));
  document.addEventListener('contextmenu', e => e.preventDefault());

  const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
  window.addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
    } else if (KEYS[e.code] && mode === 'play') {
      e.preventDefault();
      press(KEYS[e.code]);
    }
  });

  /* ---------- 타이틀·설명 그림: 게임에서 쓰는 그림 그대로 ---------- */
  function sketch(cv, fn) {
    const c = cv.getContext('2d');
    c.clearRect(0, 0, cv.width, cv.height);
    Draw.begin(c, 0.1, 1);
    fn(c);
    Draw.begin(ctx, time, dpr);
  }
  function picture(cv, mood) {
    sketch(cv, () => [[0, 78, 120], [1, 322, 120], [2, 140, 112], [4, 260, 112], [3, 200, 118]].forEach(([kind, x, y]) =>
      Draw.piece({ type: 'cat', kind }, x, y, 112, { mood })));
  }
  function help() {
    Sound.init();
    const cat = kind => ({ type: 'cat', kind });
    const PICS = {
      tilt: c => {
        c.save(); c.translate(56, 56); c.rotate(0.14); Draw.roundBox(-42, -42, 84, 84, 9, '#f8dfb5', 6); c.restore();
        Draw.piece(cat(0), 74, 62, 44, { mood: 'wow' });
        Draw.stroke([[20, 50], [42, 53]], 5); Draw.stroke([[24, 66], [40, 68]], 5);
      },
      pop: () => [[30, 74], [82, 74], [56, 36]].forEach(([x, y]) => Draw.piece(cat(2), x, y, 52, { mood: 'joy' })),
      box: () => Draw.piece({ type: 'box', kind: 0 }, 56, 58, 88),
      sleepy: () => Draw.piece({ type: 'sleepy', kind: 3 }, 54, 60, 88),
      churu: () => Draw.piece({ type: 'churu', kind: -1 }, 56, 56, 92),
    };
    document.querySelectorAll('#help canvas').forEach(cv => sketch(cv, PICS[cv.dataset.pic]));
    $('helpOk').textContent = mode === 'paused' ? '계속하기' : mode === 'over' ? '돌아가기' : '시작!'; // 게임 중이면 하던 판으로, 끝난 뒤면 결과로 돌아간다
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
