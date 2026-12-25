// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic, TOP = 70, RING = 420, DRUM = 486, X = { L: 120, R: 360, B: 240 };
  const BEST = 'octo-drum-best', SEEN = 'octo-drum-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], gone = [], banner = null;
  let freeze = 0, shake = 0;
  let anchor = null, cue = null; // anchor: 노래 0초에 해당하는 오디오 시각, cue: 다음에 낼 반주 칸
  const arm = [0, 0], glow = { L: 0, R: 0 }, kid = { L: 0, R: 0 }, band = [0, 0, 0, 0, 0];
  let face = 'idle', faceT = 0, inkA = 0;

  const readBest = () => { try { return +localStorage.getItem(BEST) || 0; } catch (e) { return 0; } };
  const writeBest = v => { try { localStorage.setItem(BEST, v); } catch (e) { /* 저장 불가 환경 */ } };
  const points = v => v.toLocaleString('ko-KR') + '점';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const s = Math.min(W / CFG.w, H / CFG.h);
    view = { s, x: (W - CFG.w * s) / 2, y: (H - CFG.h * s) * 0.6 };
  }

  /* ---------- 흐름 ---------- */
  function show(name) {
    ['notes', 'title', 'help', 'pause', 'result'].forEach(id => $(id).hidden = id !== name);
  }

  function reset() {
    game = Logic.createGame();
    fx = []; parts = []; gone = []; banner = null;
    freeze = shake = inkA = faceT = 0;
    anchor = null; cue = { s: game.sections[0], i: 0 };
    arm.fill(0); band.fill(0);
  }

  function start() {
    Sound.init();
    reset();
    mode = 'play';
    show(null);
    $('hud').hidden = false;
    hud();
    anchor = null;
  }

  function pause() {
    if (mode !== 'play') return;
    mode = 'paused';
    show('pause');
    $('resume').focus();
  }

  function resume() {
    Sound.init();
    mode = 'play';
    freeze = 0.8; // 내려오던 중이면 다시 볼 틈
    popup('준비!', 240, 330, '#fff27a', 48, 0.8, true);
    show(null);
    anchor = null;
  }

  function finish() {
    mode = 'over';
    const best = readBest(), ended = game;
    if (ended.score > best) writeBest(ended.score);
    setTimeout(() => {
      if (mode !== 'over' || game !== ended) return;
      $('resultScore').textContent = points(ended.score);
      $('resultLv').textContent = `레벨 ${ended.lv} · 최고 연속 ${ended.bestCombo} · 따라 치기 ${ended.echoes}번`;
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

  /* ---------- 박자: 게임 시간을 실제로 들리는 소리에 맞춘다 ---------- */
  function sync(dt) {
    const c = Sound.now();
    if (c === null) return dt; // 소리가 없으면 화면 시간으로 간다
    const heard = c - Sound.late();
    if (anchor === null || Math.abs(heard - anchor - game.time) > 0.25) anchor = heard - game.time;
    const gap = heard - anchor - game.time;
    return Math.max(0, dt + (gap - dt) * 0.25); // 오디오 시계는 띄엄띄엄 가니 부드럽게 따라간다
  }
  // 조금 앞의 반주까지 미리 걸어 둔다
  function schedule() {
    const c = Sound.now();
    if (c === null || anchor === null) return;
    for (;;) {
      const { s, i } = cue, len = s.beat / 2, t = s.start + i * len, delay = anchor + t - c;
      if (delay > 0.16) break;
      if (delay > -0.08) {
        const bar = s.bars[Math.floor(i / 8)], quiet = bar.kind !== 'fish';
        Sound.beat(i % 8, Math.floor(i / 8), delay, len, game.layers, quiet);
        if (bar.kind === 'call') bar.call.forEach(n => { if (n.t >= t - 1e-6 && n.t < t + len - 1e-6) Sound.drum(n.side, 0.8, Math.max(0, anchor + n.t - c)); });
      }
      if (i + 1 < CFG.bars * 8) cue.i++;
      else { const next = game.sections.find(q => q.start > s.start); if (!next) break; cue = { s: next, i: 0 }; }
    }
  }

  const strike = side => { if (side !== 'R') { arm[0] = 1; glow.L = 1; } if (side !== 'L') { arm[1] = 1; glow.R = 1; } };
  const feel = (mood, t) => { face = mood; faceT = t; };
  function handle(e) {
    const live = mode === 'play';
    if (live) Sound.play(e);
    const xs = e.side === 'B' ? [X.L, X.R] : [X[e.side]];
    switch (e.type) {
      case 'level': if (e.lv > 1 || live) banner = { str: '레벨 ' + e.lv, t: 0 }; break;
      case 'drum': strike(e.side); if (live) buzz(8); break;
      case 'hit': {
        const good = e.rank === 'perfect';
        xs.forEach(x => { spray(x, RING, good ? 9 : 4, good ? ['#fff27a', '#fff', '#ffd1dc'] : ['#fff'], good ? 260 : 150, good ? 'star' : ''); gone.push({ x, side: e.side, t: 0 }); });
        popup(good ? '완벽!' : '좋아', e.side === 'B' ? 240 : xs[0], RING - 54, good ? '#fff27a' : '#fff', good ? 27 : 21, 0.45);
        feel('joy', 0.35);
        if (e.combo % 25 === 0) popup(e.combo + '연속!', 240, 250, '#fff27a', 42, 0.9);
        break;
      }
      case 'miss': popup(e.why === 'early' ? '빨라!' : e.why === 'late' ? '늦었다!' : '반대쪽!', e.side === 'B' ? 240 : xs[0], RING - 54, '#ffb0b5', 23, 0.55); feel('cry', 0.6); shake = 0.1; if (live) { bump('scoreCard', 'hit'); buzz([30, 30, 30]); } break;
      case 'roll': spray(240, RING, 3, ['#ffd95a', '#fff'], 260); break;
      case 'rolled': if (e.n) { popup(e.n + '번!', 240, 320, '#ffd95a', 28 + Math.min(20, e.n), 0.9); spray(240, 380, 16, ['#ffd95a', '#fff'], 320); } break;
      case 'layer': popup(['게', '불가사리', '해마', '거북', '해파리'][e.n - 1] + ' 등장!', 240, 520, '#ffd1dc', 34, 1.1); spray(48 + (e.n - 1) * 96, 590, 14, ['#fff27a', '#ffd1dc', '#fff'], 300, 'star'); if (live) buzz([10, 20, 20]); break;
      case 'listen': popup('들어 봐!', 240, 300, '#a5e8ff', 38, 0.9, true); break;
      case 'follow': popup('따라 해!', 240, 300, '#fff27a', 38, 0.9, true); break;
      case 'call': kid[e.side === 'B' ? 'L' : e.side] = 1; if (e.side === 'B') kid.R = 1; xs.forEach(x => { fx.push({ str: '♪', x: 240 + (x - 240) * 0.45, y: 150, color: Draw.HUE[e.side], size: 40, life: 0.6, t: 0 }); }); if (e.side !== 'R') glow.L = 0.8; if (e.side !== 'L') glow.R = 0.8; break;
      case 'echo': popup('똑같아!', 240, 250, '#ffd1dc', 48, 1.1, true); popup('+' + e.points, 240, 296, '#fff27a', 28, 1.1, true); spray(240, 250, 24, ['#fff27a', '#ff8fa3', '#fff'], 420, 'heart'); if (live) buzz([20, 30, 40]); break;
      case 'over': feel('cry', 9); popup('흥이 떨어졌어…', 240, 280, '#cfe6ff', 38, 1.5, true); if (live) finish(); break;
    }
  }

  /* ---------- 장면 ---------- */
  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr * view.s);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    if (shake > 0) ctx.translate(Math.sin(time * 70) * shake * 14, 0);
    const l = -view.x / view.s - 12, t = -view.y / view.s - 6, s = Logic.sectionAt(game), now = game.time, k = (now - s.start) / s.beat % 1, pulse = Math.pow(1 - Math.max(0, k), 3);
    const lv = Math.max(1, game.lv), bar = Logic.barAt(game), lead = Logic.leadAt(lv), Y = at => RING - (at - now) / lead * (RING - TOP + 40);
    Draw.sea(l, t, l + W / view.s + 24, t + H / view.s + 12, lv, time, pulse, game.layers);
    Draw.lane(X.L, TOP, RING, 'L', glow.L); Draw.lane(X.R, TOP, RING, 'R', glow.R);

    for (let i = 0; i < 5; i++) if (band[i] > 0.01) Draw.friend(i, 48 + i * 96, 596, time, pulse, band[i]);

    // 듣고 따라 치는 마디: 꼬마 문어
    if (bar.kind !== 'fish') {
      const q = clamp((now - bar.t) * 4, 0, 1), y = bar.kind === 'call' ? 150 - (1 - q) * 160 : 150, len = s.beat * 4;
      Draw.octopus(240, y, { size: 0.72, mood: bar.kind === 'call' ? 'wow' : 'joy', t: time, bob: pulse, arm: [kid.L, kid.R], color: '#ffc46b' });
      Draw.roundBox(170, 212, 140, 22, 11, '#fffdf8', 4);
      bar.call.forEach(n => { const u = 182 + (n.t - (bar.kind === 'call' ? bar.t : bar.t - len)) / len * 128; if (lv < 4 && (bar.kind === 'echo' || n.done)) Draw.dot(u, 223, 5, Draw.HUE[n.side]); });
      Draw.stroke([[182 + clamp((now - bar.t) / len, 0, 1) * 116, 213], [182 + clamp((now - bar.t) / len, 0, 1) * 116, 233]], 4, '#e8602f');
    }

    Draw.octopus(240, 474, { mood: faceT > 0 ? face : game.mood < 25 ? 'cry' : 'idle', t: time, bob: pulse, arm, reach: 104 });
    Draw.drum(X.L, DRUM, 'L', arm[0]); Draw.drum(X.R, DRUM, 'R', arm[1]);

    game.notes.slice().sort((a, b) => b.t - a.t).forEach(n => {
      const y = Y(n.t);
      if (y < TOP - 80) return;
      const born = clamp((y - TOP + 50) / 40, 0, 1);
      ctx.globalAlpha = born;
      if (n.kind === 'roll') { const on = now >= n.t; if (now <= n.end) { if (!on) Draw.stroke([[240, Math.max(TOP, Y(n.end))], [240, y]], 16, 'rgba(255,217,90,.55)'); Draw.puffer(240 + (on ? Math.sin(time * 40) * 2 : 0), on ? RING - 40 : Math.min(y, RING - 40), on ? Math.min(1, n.n / 12) : 0, time); } } else if (n.echo) { // 따라 칠 박자: 처음에는 보여 주고, 나중에는 외워야 한다
        if (bar.kind === 'echo' || y > TOP + 40) { if (lv < 3) (n.side === 'B' ? ['L', 'R'] : [n.side]).forEach(q => Draw.fish(X[q], y, q, q === 'L' ? 1 : -1, 46)); else if (lv < 6) { Draw.quiz(X.L, y); Draw.quiz(X.R, y); } }
      } else if (n.side === 'B') { Draw.stroke([[X.L, y], [X.R, y]], 11); Draw.stroke([[X.L, y], [X.R, y]], 5, '#fff6e2'); Draw.fish(X.L, y, 'B', 1, 62); Draw.fish(X.R, y, 'B', -1, 62); } else Draw.fish(X[n.side], y, n.side, n.side === 'L' ? 1 : -1, 60, Math.sin(time * 8 + n.id) * 0.08);
      ctx.globalAlpha = 1;
    });
    gone.forEach(f => { const q = f.t / 0.35; ctx.globalAlpha = 1 - q; Draw.fish(f.x + (f.x < 240 ? -1 : 1) * q * 60, RING - Math.sin(q * 2.4) * 70, f.side, f.x < 240 ? 1 : -1, 54, -q * 5); ctx.globalAlpha = 1; });
    if (inkA > 0.01) Draw.ink(240, 78, inkA, time);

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
      Draw.text(banner.str, 240, 190, 46 * (1 + Math.max(0, 0.2 - banner.t) * 2), '#ffb27a');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function hud() {
    const { score, lv, combo, mood } = game;
    const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    if ($('score').textContent !== points(score)) $('score').textContent = points(score);
    set('lv', 'Lv.' + Math.max(1, lv));
    set('lives', '♪ ' + combo);
    $('goalBar').style.width = mood / CFG.max * 100 + '%';
    $('goalBar').parentNode.classList.toggle('low', mood < 25);
  }

  function animate(dt) {
    shake = Math.max(0, shake - dt); faceT = Math.max(0, faceT - dt);
    for (const o of [arm, glow, kid]) for (const q in o) o[q] *= Math.exp(-dt * 13);
    band.forEach((v, i) => { band[i] += ((game.layers > i ? 1 : 0) - v) * (1 - Math.exp(-dt * 9)); });
    inkA += ((Logic.sectionAt(game).ink && Logic.barAt(game).kind === 'fish' ? 0.95 : 0) - inkA) * (1 - Math.exp(-dt * 5));
    parts = parts.filter(p => { p.vy += 420 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return (p.t += dt) < p.life; });
    fx = fx.filter(f => (f.t += dt) < f.life);
    gone = gone.filter(f => (f.t += dt) < 0.35);
    if (banner && (banner.t += dt) > 1.3) banner = null;
  }

  function play(dt) {
    const demo = mode === 'title';
    if (demo) { // 타이틀 뒤에서 혼자 치기
      const n = game.notes.find(q => (q.kind === 'tap' ? game.time >= q.t : game.time >= q.t && Math.sin(time * 60) > 0.8));
      if (n) Logic.hit(game, n.side);
      Logic.step(game, dt);
    } else { Logic.step(game, sync(dt)); if (!game.over) schedule(); }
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

  /* ---------- 입력: 화면 왼쪽·가운데·오른쪽 · 키보드 ---------- */
  function tap(side) {
    if (mode !== 'play' || freeze > 0) return;
    const c = Sound.now(); // 마지막 프레임 뒤로 흐른 시간까지 맞춰서 판정한다
    if (c !== null && anchor !== null) { const gap = c - Sound.late() - anchor - game.time; if (gap > 0 && gap < 0.1) Logic.step(game, gap); }
    Logic.hit(game, side);
  }
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0) return;
    const x = (e.clientX - view.x) / view.s;
    tap(x < 178 ? 'L' : x > 302 ? 'R' : 'B');
  });
  document.addEventListener('contextmenu', e => e.preventDefault());
  const KEY = { KeyF: 'L', KeyD: 'L', ArrowLeft: 'L', KeyJ: 'R', KeyK: 'R', ArrowRight: 'R', Space: 'B', ArrowDown: 'B' };
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
    } else if (KEY[e.code] && mode === 'play') { e.preventDefault(); if (!e.repeat) tap(KEY[e.code]); }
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
      Draw.octopus(160, 84, { size: 1.02, mood, t: 0.4, arm: [0.2, 0.9], reach: 84 });
      Draw.drum(66, 98, 'L', 0); Draw.drum(254, 98, 'R', 0.6);
      Draw.fish(48, 34, 'L', 1, 46); Draw.fish(272, 36, 'R', -1, 46);
    });
  }
  function help() {
    Sound.init();
    const PICS = {
      tap: () => { Draw.lane(56, 0, 64, 'L', 0); Draw.fish(56, 60, 'L', 1, 64); },
      both: () => { Draw.stroke([[26, 56], [86, 56]], 12); Draw.stroke([[26, 56], [86, 56]], 5, '#fff6e2'); Draw.fish(26, 56, 'B', 1, 50); Draw.fish(86, 56, 'B', -1, 50); },
      echo: () => { Draw.octopus(56, 62, { size: 0.68, mood: 'wow', color: '#ffc46b', arm: [0, 1] }); },
      roll: () => { Draw.puffer(56, 56, 0.55, 0); },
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
