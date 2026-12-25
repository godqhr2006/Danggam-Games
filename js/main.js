// 게임 루프, 화면 배치, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const BEST = 'takoyaki-best';

  let game = Logic.createGame();
  let mode = 'title'; // title | play | paused | over
  let W = 0, H = 0, time = 0, last = 0, flash = 0, shake = 0;
  let view = {};
  let fx = [], parts = [], fliers = [], squash = new Map();
  const strokes = new Map(); // pointerId → { x, y, at }
  const actors = new Map(); // 손님 id → 화면 속 손님

  const readBest = () => { try { return +localStorage.getItem(BEST) || 0; } catch (e) { return 0; } };
  const writeBest = v => { try { localStorage.setItem(BEST, v); } catch (e) { /* 저장 불가 환경 */ } };
  const won = v => v.toLocaleString('ko-KR') + '원';

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout();
  }

  // 위: 손님, 가운데: 철판, 아래: 접시와 점화 손잡이
  function layout() {
    const small = H < 640;
    const top = small ? 178 : 210, bottom = small ? 84 : 112;
    const s = Math.max(24, Math.min((W - 28) / game.cols, (H - top - bottom - 16) / game.rows, 132));
    const bw = s * game.cols, bh = s * game.rows;
    const x = (W - bw) / 2, y = top + Math.max(8, (H - top - bottom - bh) / 2);
    view = {
      s, x, y, bw, bh, top, small,
      custY: top - 22 - (small ? 29 : 36), custR: small ? 19 : 24,
      knob: { x: Math.min(W - 52, x + bw - 20), y: H - bottom / 2 + 4, r: small ? 24 : 30 },
      trayX: Math.max(14, x), trayY: H - bottom / 2 + 4,
    };
  }

  const cellPos = (col, row) => [view.x + (col + 0.5) * view.s, view.y + (row + 0.5) * view.s];
  const custPos = i => [W / 2 + (i - 1.5) * Math.min(100, (W - 20) / 4), view.custY];

  /* ---------- 손님: 걸어 들어와서, 조르고, 받아먹고, 나간다 ---------- */
  function actor(q) {
    let a = actors.get(q.id);
    if (!a) {
      const i = game.queue.indexOf(q);
      const home = custPos(i < 0 ? game.queue.length : i)[0];
      actors.set(q.id, a = { q, x: W + 50, home, state: 'wait', t: 0, pending: 0, chomp: 0, bob: 0 });
    }
    return a;
  }

  const mouth = a => [a.x, view.custY + view.custR * 0.4 - a.bob];

  function walk(a, to, speed, dt) {
    const d = to - a.x;
    a.x += Math.sign(d) * Math.min(Math.abs(d), speed * dt);
    return Math.abs(d) > 3;
  }

  function updateActors(dt) {
    game.queue.forEach(actor);
    actors.forEach((a, id) => {
      a.chomp = Math.max(0, a.chomp - dt);
      let moving = false;
      if (a.state === 'wait') {
        const i = game.queue.indexOf(a.q);
        if (i >= 0) moving = walk(a, a.home = custPos(i)[0], Math.max(480, W * 0.9), dt);
      } else if (a.t === 0 && Math.abs(a.x - a.home) > 3) {
        moving = walk(a, a.home, Math.max(480, W * 0.9), dt); // 오자마자 다 받은 손님도 일단 자리까지는 온다
      } else if (a.pending === 0 && a.chomp === 0) {
        // 다 받았거나 화난 손님은 잠깐 반응하고 왼쪽으로 나간다
        a.t += dt;
        if (a.t > 0.4) moving = walk(a, -80, Math.max(300, W * 0.6), dt);
        if (a.x <= -60) actors.delete(id);
      }
      const hop = a.state === 'happy' && a.t > 0 && a.t <= 0.4 ? Math.sin(a.t / 0.4 * Math.PI) * 18 : 0;
      a.bob = moving ? Math.abs(Math.sin(time * 15 + id)) * 7 : hop;
    });
  }

  function drawActors() {
    const counter = view.top - 22, r = view.custR;
    const list = [...actors.values()].sort((a, b) => (a.state === 'wait') - (b.state === 'wait') || b.x - a.x);
    for (const a of list) {
      const i = game.queue.indexOf(a.q), front = i === 0 && a.state === 'wait';
      const k = Math.max(0, a.q.patience / a.q.max);
      const arrived = i >= 0 && Math.abs(a.x - custPos(i)[0]) < 8;
      const mood = a.chomp > 0 ? 'eat' : a.state === 'angry' || (a.state === 'wait' && k < 0.25) ? 'angry'
        : a.state === 'happy' ? 'joy' : front && arrived ? 'want' : k < 0.55 ? 'flat' : 'happy';
      const shiver = a.state === 'wait' && k < 0.25 ? Math.sin(time * 40) * 2 : 0;
      const y = view.custY - a.bob;
      ctx.save();
      ctx.beginPath();
      ctx.rect(-100, 0, W + 200, counter);
      ctx.clip();
      Draw.customer(a.x + shiver, y, r, a.q.look, a.q.id, { mood, chomp: a.chomp });
      ctx.restore();
      const left = a.q.want - a.q.got + a.pending;
      if (a.state !== 'angry' && left > 0) Draw.bubble(a.x, y - r * 1.28, left, front, k < 0.25);
      if (a.state === 'wait') Draw.patience(a.x, counter + 8, r * 2.2, k);
    }
  }

  /* ---------- 흐름 ---------- */
  function show(name) {
    ['notes', 'title', 'pause', 'result'].forEach(id => $(id).hidden = id !== name);
  }

  const music = () => Sound.startMusic(() => Math.min(1.6, Logic.speed(game)));

  function start() {
    Sound.init();
    game = Logic.createGame();
    mode = 'play'; fx = []; parts = []; fliers = []; squash.clear(); strokes.clear(); actors.clear(); flash = shake = 0;
    show(null);
    $('hud').hidden = false;
    layout();
    hud();
    music();
  }

  function pause() {
    if (mode !== 'play') return;
    mode = 'paused';
    strokes.clear();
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
    strokes.clear();
    Sound.stopMusic();
    const money = game.money, best = readBest();
    if (money > best) writeBest(money);
    const ended = game;
    setTimeout(() => {
      if (mode !== 'over' || game !== ended) return;
      $('resultMoney').textContent = won(money);
      $('resultBest').textContent = money > best ? '✨ 최고 기록 ✨' : '최고 ' + won(best);
      show('result');
      $('again').focus();
    }, 900);
  }

  /* ---------- 이벤트 → 연출 ---------- */
  function popup(str, x, y, color, size = 28) { fx.push({ str, x, y, color, size, t: 0 }); }

  function spray(x, y, n, colors, power) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.35 + Math.random()) * power;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.5,
        r: 2.5 + Math.random() * 5, color: colors[i % colors.length], t: 0, life: 0.35 + Math.random() * 0.3 });
    }
  }

  function buzz(ms) {
    if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(ms);
  }

  // 꺼낸 타코가 손님이나 접시로 날아간다
  function fly(e, to) {
    const from = e.col >= 0 ? cellPos(e.col, e.row) : [view.trayX + 20, view.trayY];
    fliers.push({ from, to, gold: e.gold, t: 0 });
  }

  function handle(e) {
    Sound.play(e);
    const at = e.col >= 0 ? cellPos(e.col, e.row) : null;
    const key = e.col + ',' + e.row;
    switch (e.type) {
      case 'pour': squash.set(key, 0.3); spray(at[0], at[1], 5, ['#fff0c4', '#fff'], 120); break;
      case 'flip': squash.set(key, 0.4); spray(at[0], at[1], 8, ['#ffe3a1', '#cf8a45'], 200); buzz(12); break;
      case 'clean': spray(at[0], at[1], 10, ['#2a2024', '#8a8087'], 220); break;
      case 'out': {
        spray(at[0], at[1], e.gold ? 18 : 9, e.gold ? ['#fff27a', '#f2a93b', '#fff'] : ['#dd9a4c', '#fff0c4'], e.gold ? 320 : 220);
        buzz(e.gold ? 25 : 12);
        if (e.gold && e.chain === 1) popup('노릇!', at[0], at[1] - view.s * 0.4, '#fff27a', 30);
        if (e.chain >= 3) popup(e.chain + ' 연속!', W / 2, view.y - 6, '#ff9fb2', 24 + Math.min(e.chain, 10) * 2);
        break;
      }
      case 'arrive': actor(e.who); break;
      case 'serve': {
        const a = actors.get(e.id);
        if (!a) break;
        a.pending++;
        fly(e, a);
        popup('+' + e.value, a.x + view.custR * 1.4, view.custY + 10, e.gold ? '#fff27a' : '#fff', 18);
        break;
      }
      case 'store': fly(e, [view.trayX + 16 + (game.tray.length - 1) * 24, view.trayY]); break;
      case 'waste': fly(e, [at[0], H + 40]); break;
      case 'happy': {
        const a = actors.get(e.id);
        if (a) { a.state = 'happy'; popup('♥', a.x, view.custY - view.custR, '#ff7d9c', 40); }
        break;
      }
      case 'burn': spray(at[0], at[1], 12, ['#2a2024', '#57505a'], 260); popup('앗!', at[0], at[1] - view.s * 0.4, '#ff8a95', 30); break;
      case 'angry': {
        const a = actors.get(e.id);
        if (a) { a.state = 'angry'; popup('흥!', a.x, view.custY - view.custR, '#ff8a95', 34); }
        break;
      }
      case 'hurt':
        flash = 0.4; shake = 6; buzz(120);
        $('hearts').classList.remove('hit');
        void $('hearts').offsetWidth;
        $('hearts').classList.add('hit');
        break;
      case 'grow': layout(); break;
      case 'gasoff': popup('픽…', view.knob.x - 40, view.knob.y - 40, '#aee6ff', 30); break;
      case 'gason': spray(view.knob.x, view.knob.y - 30, 16, ['#63b9ff', '#e6f7ff', '#ffe45c'], 260); break;
      case 'over': finish(); break;
    }
  }

  const drain = () => { game.events.splice(0).forEach(handle); };

  /* ---------- 장면 ---------- */
  function progress(c) {
    const C = Logic.CFG;
    const dur = { raw: C.cook1, flip: C.flipBurn, back: C.cook2, done: C.doneBurn }[c.state];
    return dur ? Math.min(1, c.t / dur) : 0;
  }

  function scene() {
    const { s, x, y, bw, bh } = view;
    Draw.begin(ctx, time);
    Draw.background(W, H, view.top - 22, game.gas);
    ctx.save();
    if (shake > 0.3) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

    drawActors();

    // 철판과 가스불
    Draw.box(x - 8, y - 8, bw + 16, bh + 16, 22, '#6b5d66', 5);
    if (game.gas) {
      const n = Math.floor(bw / 34);
      for (let i = 0; i < n; i++) Draw.flame(x + (i + 0.5) * bw / n, y + bh + 24, 13, i * 1.7);
    }
    game.cells.forEach(c => {
      const [cx, cy] = cellPos(c.col, c.row);
      Draw.cell(c, cx, cy, s, { gas: game.gas, progress: progress(c), gold: Logic.isGold(c), squash: squash.get(c.col + ',' + c.row) || 0 });
    });
    if (!game.gas) { ctx.fillStyle = 'rgba(60,55,110,.28)'; ctx.fillRect(x - 8, y - 8, bw + 16, bh + 16); }

    // 접시
    const cap = Logic.CFG.trayCap;
    Draw.box(view.trayX, view.trayY + 4, cap * 24 + 8, 16, 8, '#fffdf8', 3);
    game.tray.forEach((b, i) => Draw.ball(view.trayX + 16 + i * 24, view.trayY, 11, b.gold, true, i));
    Draw.knob(view.knob.x, view.knob.y, view.knob.r, game.gas);

    fliers.forEach(f => {
      const k = Math.min(1, f.t / 0.32);
      const to = Array.isArray(f.to) ? f.to : mouth(f.to);
      const px = f.from[0] + (to[0] - f.from[0]) * k;
      const py = f.from[1] + (to[1] - f.from[1]) * k - Math.sin(k * Math.PI) * 60;
      Draw.ball(px, py, Math.max(10, s * 0.26) * (1 - k * 0.45), f.gold);
    });
    parts.forEach(p => {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      Draw.oval(p.x, p.y, p.r, p.r * 0.85, p.color, 1.5, p.r);
    });
    fx.forEach(f => {
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, f.t - 0.5) * 3);
      Draw.text(f.str, f.x, f.y - f.t * 45, f.size * (1 + Math.max(0, 0.12 - f.t) * 4), f.color);
    });
    ctx.globalAlpha = 1;
    ctx.restore();
    if (flash > 0) { ctx.fillStyle = `rgba(255,70,90,${flash})`; ctx.fillRect(0, 0, W, H); }
  }

  function hud() {
    $('hearts').textContent = '❤️'.repeat(Math.max(0, game.hearts)) + '🤍'.repeat(Logic.CFG.hearts - Math.max(0, game.hearts));
    $('money').textContent = won(game.money);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (mode !== 'paused') {
      time += dt;
      if (mode === 'play') { Logic.update(game, dt); drain(); hud(); }
      shake *= Math.pow(0.001, dt);
      flash = Math.max(0, flash - dt * 1.6);
      squash.forEach((v, k) => v > dt ? squash.set(k, v - dt) : squash.delete(k));
      fx = fx.filter(f => (f.t += dt) < 0.85);
      fliers = fliers.filter(f => {
        if ((f.t += dt) < 0.32) return true;
        if (!Array.isArray(f.to)) { // 손님 입에 도착: 냠
          f.to.pending--;
          f.to.chomp = 0.25;
          Sound.play({ type: 'chomp' });
        }
        return false;
      });
      if (mode !== 'title') updateActors(dt);
      parts = parts.filter(p => {
        p.vy += 1100 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        return (p.t += dt) < p.life;
      });
    }
    scene();
    requestAnimationFrame(frame);
  }

  /* ---------- 입력: 탭 + 문지르기 ---------- */
  const toCell = (px, py) => [(px - view.x) / view.s, (py - view.y) / view.s];

  function move(p, px, py) {
    Logic.stroke(game, p, ...toCell(p.x, p.y), ...toCell(px, py));
    p.x = px; p.y = py;
    drain(); hud();
  }

  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (mode !== 'play') return;
    const k = view.knob;
    if (!game.gas && Math.hypot(e.clientX - k.x, e.clientY - k.y) < k.r * 1.8) { Logic.relight(game); drain(); return; }
    canvas.setPointerCapture(e.pointerId);
    const p = { x: e.clientX, y: e.clientY, at: null };
    strokes.set(e.pointerId, p);
    move(p, e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', e => {
    const p = strokes.get(e.pointerId);
    if (!p || mode !== 'play') return;
    move(p, e.clientX, e.clientY);
  });
  ['pointerup', 'pointercancel'].forEach(type => canvas.addEventListener(type, e => strokes.delete(e.pointerId)));
  document.addEventListener('contextmenu', e => e.preventDefault());

  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
    } else if (e.code === 'Space' && mode === 'play') {
      e.preventDefault();
      Logic.relight(game); drain();
    }
  });

  $('startBtn').onclick = $('again').onclick = $('restart').onclick = start;
  $('resume').onclick = resume;
  $('notesOk').onclick = () => show('title');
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
  requestAnimationFrame(frame);
})();
