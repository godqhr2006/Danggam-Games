// 게임 루프, 장면 구성, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const faceCanvas = $('bossFace'), faceCtx = faceCanvas.getContext('2d');
  const resultCanvas = $('resultArt'), resultCtx = resultCanvas.getContext('2d');

  const SEEN = 'mochi-duel-help';

  let game = Logic.createGame();
  let mode = 'title'; // title | play | paused | over
  let W = 0, H = 0, u = 1, time = 0, last = 0, camX = 0, shake = 0, flash = 0, smug = 0;
  let fx = [], parts = [], bursts = [];
  const CALM = 0.35; // 흔들림 세기 (1이 예전 값)
  let drip = 0;
  let stop = 0, punch = 0, white = 0, combo = 0, comboT = 0; // 타격 연출
  const guards = new Set(); // 방패를 누르고 있는 입력들

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    u = Math.min(W / 700, H / 700);
  }

  /* ---------- 흐름 ---------- */
  function show(name) {
    ['notes', 'title', 'help', 'pause', 'result'].forEach(id => $(id).hidden = id !== name);
  }

  function start() {
    Sound.init();
    game = Logic.createGame();
    mode = 'play'; camX = 0; fx = []; parts = []; bursts = []; shake = flash = smug = stop = punch = white = combo = comboT = drip = 0;
    guards.clear();
    show(null);
    $('hud').hidden = $('pad').hidden = false;
    Sound.startMusic(() => game.boss.angry);
  }

  function pause() {
    if (mode !== 'play') return;
    mode = 'paused';
    releaseGuard();
    Sound.stopMusic();
    show('pause');
    $('resume').focus();
  }

  function resume() {
    mode = 'play';
    show(null);
    Sound.startMusic(() => game.boss.angry);
  }

  function finish() {
    mode = 'over';
    Sound.stopMusic();
    releaseGuard();
    const win = game.result === 'win';
    setTimeout(() => {
      if (mode !== 'over') return;
      $('resultTitle').textContent = win ? '승리!' : '패배…';
      show('result');
      $('pad').hidden = true;
      $('again').focus();
    }, 1100);
  }

  function releaseGuard() {
    guards.clear();
    Logic.setGuard(game, false);
    document.querySelectorAll('.pad button').forEach(b => b.classList.remove('down'));
  }

  function guard(source, held) {
    held ? guards.add(source) : guards.delete(source);
    Logic.setGuard(game, guards.size > 0);
  }

  /* ---------- 이벤트 → 연출 ---------- */
  function popup(str, x, y, color, size = 40) { fx.push({ str, x, y, color, size, t: 0 }); }

  // 조각 튀기기
  function spray(x, y, n, colors, power) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.35 + Math.random()) * power * u;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.35 * u,
        r: (5 + Math.random() * 12) * u, color: colors[i % colors.length], t: 0, life: 0.45 + Math.random() * 0.35 });
    }
  }
  function burst(x, y, r, color) { bursts.push({ x, y, r: r * u, color, t: 0, a: Math.random() * 6 }); }

  // hitstop(멈춤), 흔들림, 화면 펀치를 한 번에
  function impact(s, sh, p) {
    stop = Math.max(stop, s);
    shake = Math.max(shake, sh);
    punch = p;
    if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(Math.round(s * 400));
  }

  // 왕푸딩이 찔리면 시야 전체가 푸딩처럼 출렁인다
  function jiggle(k) {
    if (!canvas.animate) return;
    const f = (x, y, skew) => ({ transform: `scale(${1 + k + x * k}, ${1 + k + y * k}) skewX(${skew * k * 45}deg)` });
    canvas.animate([{ transform: 'none' }, f(1, -0.6, 0.5), f(-0.3, 0.3, -0.2), { transform: 'none' }],
      { duration: 260, easing: 'ease-out' });
  }

  // 화나면 시야 위에서 캐러멜이 흘러내린다
  function caramel() {
    if (drip <= 0) return;
    const grow = 1 - Math.pow(1 - drip, 3);
    const step = W / 8;
    ctx.beginPath();
    ctx.moveTo(-20, -20);
    ctx.lineTo(-20, 80 * u * grow);
    for (let i = 0; i < 8; i++) {
      const len = (150 + ((i * 53) % 130) + Math.sin(time * 1.6 + i * 2) * 14) * u * grow;
      const x = i * step;
      ctx.bezierCurveTo(x + step * 0.3, 30 * u * grow, x + step * 0.3, len, x + step * 0.5, len);
      ctx.bezierCurveTo(x + step * 0.7, len, x + step * 0.7, 30 * u * grow, x + step, 46 * u * grow);
    }
    ctx.lineTo(W + 20, -20);
    ctx.closePath();
    ctx.fillStyle = 'rgba(185,113,60,.93)';
    ctx.fill();
    ctx.lineWidth = 5 * u;
    ctx.strokeStyle = '#5b3a32';
    ctx.stroke();
  }

  function handle(e) {
    Sound.play(e);
    const hx = W / 2 + (game.hero.lane - camX) * 210 * u, floorY = H * 0.66;
    const heroY = floorY - 190 * u;
    if (e.type === 'bosshit') {
      // 용사가 화면(왕푸딩의 눈) 쪽으로 달려들어 찌른 자리
      const x = hx + (Math.random() - 0.5) * 70 * u, y = floorY + 60 * u;
      const big = e.open;
      combo = comboT > 0 ? combo + 1 : 1;
      comboT = 1.2;
      jiggle(big ? 0.03 : 0.012);
      impact(big ? 0.14 : 0.07, big ? 34 : 16, big ? 0.09 : 0.045);
      white = big ? 0.65 : 0.25;
      burst(x, y, big ? 190 : 105, big ? '#ffe45c' : '#fff');
      spray(x, y, big ? 34 : 14, ['#ffd96a', '#ffe9a0', '#b9713c', '#fff'], big ? 900 : 560);
      popup(big ? '푸욱!!' : '콕!', x + 100 * u, y - 60 * u, big ? '#ffe45c' : '#fff', big ? 82 : 50);
      if (combo > 1) popup(combo + ' 연타!', W / 2, H * 0.26, '#ff9fb2', 34 + Math.min(combo, 8) * 4);
      $('bossFace').classList.remove('squish');
      void $('bossFace').offsetWidth;
      $('bossFace').classList.add('squish');
    }
    if (e.type === 'perfect') {
      impact(0.2, 24, 0.1);
      white = 0.8;
      burst(hx, floorY - 70 * u, 230, '#aee6ff');
      spray(hx, floorY - 70 * u, 30, ['#aee6ff', '#fff', '#ffe45c'], 850);
      popup('완벽 방어!!', W / 2, heroY - 40 * u, '#aee6ff', 70);
    }
    if (e.type === 'block') {
      impact(0.07, 14, 0.04);
      burst(hx, floorY - 70 * u, 120, '#fff');
      spray(hx, floorY - 70 * u, 12, ['#e3a75c', '#7a4a33'], 520);
      popup('팅!', hx, heroY, '#aee6ff', 52);
    }
    if (e.type === 'dodged') popup('휙!', hx, heroY, '#c8ffb0');
    if (e.type === 'impact') { // 빗나가도 바닥은 울린다
      shake = Math.max(shake, 16);
      spray(W / 2 + (e.target - camX) * 210 * u, floorY, e.attack === 'blob' ? 20 : 12,
        e.attack === 'blob' ? ['#c97f3d', '#ffd9a0'] : ['#f0c98a', '#fff1d6'], 500);
    }
    if (e.type === 'hurt') {
      impact(0.13, 36, -0.08);
      burst(hx, floorY - 80 * u, 170, '#ff5d6c');
      spray(hx, floorY - 80 * u, 22, ['#fffaf6', '#ffd1dc', '#8fd3ff'], 700);
      popup('아야!', hx, heroY, '#ff8a95', 66);
      flash = 0.55; smug = 1.2; combo = 0;
    }
    if (e.type === 'tired') popup('헥헥…', hx, heroY, '#fff', 30);
    if (e.type === 'angry') shake = 28;
    if (e.type === 'win') { impact(0.35, 46, 0.12); white = 1; spray(W / 2, H * 0.55, 90, ['#ffd96a', '#b9713c', '#ff9fb2', '#fff'], 1100); }
    if (e.type === 'win' || e.type === 'lose') finish();
  }

  function effects() {
    bursts.forEach(b => {
      const k = b.t / 0.22;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k * k);
      ctx.translate(b.x, b.y);
      ctx.rotate(b.a);
      ctx.beginPath();
      for (let i = 0; i < 20; i++) {
        const a = i / 20 * Math.PI * 2, r = b.r * (i % 2 ? 0.38 : 1) * (0.55 + Math.min(1, k) * 0.6);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.lineWidth = 5 * u;
      ctx.strokeStyle = '#5b3a32';
      ctx.stroke();
      // 퍼지는 충격 고리
      ctx.beginPath();
      ctx.arc(0, 0, b.r * (0.6 + k), 0, Math.PI * 2);
      ctx.lineWidth = Math.max(0.5, 14 * u * (1 - k));
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      ctx.restore();
    });
    parts.forEach(p => {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      Draw.oval(p.x, p.y, p.r, p.r * 0.85, p.color, 2.5 * u, p.r);
    });
    ctx.globalAlpha = 1;
  }

  /* ---------- 장면 ---------- */
  function scene() {
    const b = game.boss, h = game.hero;
    const horizon = H * 0.44, floorY = H * 0.66;
    const windup = b.state === 'windup' && mode !== 'title';
    const p = windup ? Math.min(1, b.t / b.dur) : 0;
    const laneX = lane => W / 2 + (lane - camX) * 210 * u;

    Draw.begin(ctx, time);
    ctx.save();
    ctx.translate(W / 2, H * 0.6);
    ctx.scale(1 + punch * CALM, 1 + punch * CALM);
    ctx.translate(-W / 2, -H * 0.6);
    if (shake > 0.3) ctx.translate((Math.random() - 0.5) * shake * CALM * u, (Math.random() - 0.5) * shake * CALM * u);
    Draw.background(W, H, horizon, u, camX, b.angry);

    // 용사
    let mood = 'normal';
    if (game.result === 'win') mood = 'happy';
    else if (game.result === 'lose') mood = 'cry';
    else if (h.action === 'hurt') mood = 'hurt';
    else if (h.action === 'thrust' || h.action === 'guard') mood = 'determined';
    else if (h.hp <= 30) mood = 'cry';
    const hx = laneX(h.lane);
    const lunge = h.action === 'thrust' ? Math.sin(Math.min(1, h.t / (Logic.CFG.thrustHitAt * 2.4)) * Math.PI) : 0;
    Draw.hero(hx, floorY + lunge * 90 * u, (1.08 + lunge * 0.5) * u, { action: h.action, t: h.t, dir: h.dir, mood, time });

    bossHands(b, windup, p, laneX, floorY);

    effects();

    fx.forEach(f => {
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, f.t - 0.5) * 3);
      Draw.text(f.str, f.x, f.y - f.t * 60 * u, f.size * u * (1 + Math.max(0, 0.12 - f.t) * 6), f.color);
      ctx.globalAlpha = 1;
    });
    ctx.restore();
    caramel();

    if (white > 0) { ctx.fillStyle = `rgba(255,255,255,${white * 0.7})`; ctx.fillRect(0, 0, W, H); }
    if (flash > 0) { ctx.fillStyle = `rgba(255,70,90,${flash})`; ctx.fillRect(0, 0, W, H); }
  }

  function bossHands(b, windup, p, laneX, floorY) {
    const s = u * (W < H ? 0.8 : 1);
    const bob = Math.sin(time * 2.4) * 7 * s;
    const lx = Math.max(70 * s, W * 0.1), rx = Math.min(W - 70 * s, W * 0.9);
    const base = H - 90 * u - (W < H ? 80 : 0); // 세로 화면에선 터치 버튼 위로

    // 오른손(화면 오른쪽): 숟가락
    let hand = [rx, base + bob], tip = [rx - 70 * s, base - 210 * s + bob];
    const ease = v => 1 - Math.pow(1 - v, 3);
    const mix = (a, c, k) => [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k];
    if (windup && b.attack === 'slam') {
      tip = mix(tip, [laneX(b.target) + 90 * s, H * 0.19], ease(p));
      hand = mix(hand, [rx - 40 * s, base - 90 * s], ease(p));
    }
    if (windup && b.attack === 'sweep') {
      tip = mix(tip, [W + 10 * s, floorY - 80 * s], ease(p));
      hand = mix(hand, [W + 40 * s, base - 40 * s], ease(p));
    }
    // 내려친 직후의 잔상
    const struck = (b.state === 'open' || b.state === 'recover') && b.t < 0.3;
    if (struck && b.attack === 'slam') {
      tip = [laneX(b.target) + 20 * s, floorY + 20 * u];
      hand = [rx - 90 * s, base];
      Draw.text('쿵!', laneX(b.target), floorY + 60 * u, 48 * u, '#ffd45c');
    }
    if (struck && b.attack === 'sweep') {
      const k = b.t / 0.3;
      tip = [W - W * k, floorY - 30 * u];
      hand = [W - W * k + 230 * s, base];
    }
    Draw.spoon(hand[0], hand[1], tip[0], tip[1], s);
    Draw.paw(hand[0], hand[1], s, 21);

    // 왼손: 캐러멜
    let left = [lx, base + 20 * s - bob];
    if (windup && b.attack === 'blob') {
      left = [lx + 20 * s, base - 70 * s];
      const hold = [left[0] + 30 * s, left[1] - 140 * s];
      const pos = mix(hold, [laneX(b.target), floorY - 60 * u], p);
      pos[1] -= Math.sin(p * Math.PI) * 130 * u;
      const r = 62 - p * 18;
      Draw.oval(pos[0], pos[1], r * s, r * 0.92 * s, '#c97f3d', 5 * s, 31);
      Draw.oval(pos[0] - r * 0.3 * s, pos[1] - r * 0.35 * s, r * 0.2 * s, r * 0.13 * s, '#ffd9a0', 0);
    }
    Draw.paw(left[0], left[1], s, 41);
  }

  /* ---------- HUD ---------- */
  function hud() {
    const b = game.boss, h = game.hero;
    $('hp').style.width = h.hp + '%';
    $('sp').style.width = h.stamina + '%';
    $('boss').style.width = (b.hp / Logic.CFG.bossHp * 100) + '%';

    faceCtx.clearRect(0, 0, 96, 96);
    Draw.bossFace(faceCtx, 48, 52, 40, b.hp <= 0 ? 'cry' : smug > 0 ? 'smug' : b.angry ? 'angry' : 'normal');
    if (!$('result').hidden) {
      resultCtx.clearRect(0, 0, 200, 160);
      Draw.bossFace(resultCtx, 100, 90, 68, game.result === 'win' ? 'cry' : 'smug');
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (mode !== 'paused') {
      // hitstop 동안에는 게임이 멈추고 흔들림만 남는다
      const frozen = stop > 0;
      stop = Math.max(0, stop - dt);
      white = Math.max(0, white - dt * 7);
      if (!frozen) {
        time += dt;
        if (mode === 'play') Logic.update(game, dt);
        else if (mode === 'over') game.hero.t += dt;
        game.events.splice(0).forEach(handle);
        camX += (game.hero.lane - camX) * Math.min(1, dt * 11);
        shake *= Math.pow(0.001, dt);
        punch *= Math.pow(0.0005, dt);
        flash = Math.max(0, flash - dt * 1.8);
        smug = Math.max(0, smug - dt);
        comboT = Math.max(0, comboT - dt);
        if (game.boss.angry && mode !== 'title') drip = Math.min(1, drip + dt * 0.8);
        fx = fx.filter(f => (f.t += dt) < 0.85);
        bursts = bursts.filter(b => (b.t += dt) < 0.22);
        parts = parts.filter(p => {
          p.vy += 2200 * u * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          return (p.t += dt) < p.life;
        });
      }
    }
    scene();
    if (mode !== 'title') hud();
    requestAnimationFrame(frame);
  }

  /* ---------- 입력 ---------- */
  function act(cmd) {
    if (mode !== 'play') return;
    Logic.input(game, cmd);
    game.events.splice(0).forEach(handle);
  }

  // 한글 입력 상태에서도 동작하도록 e.code를 쓴다
  const KEYS = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyJ: 'thrust', KeyK: 'guard' };

  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
      return;
    }
    const cmd = KEYS[e.code];
    if (!cmd) return;
    e.preventDefault();
    if (e.repeat || mode !== 'play') return;
    cmd === 'guard' ? guard(e.code, true) : act(cmd);
  });
  window.addEventListener('keyup', e => { if (KEYS[e.code] === 'guard') guard(e.code, false); });

  document.querySelectorAll('.pad button').forEach(btn => {
    const cmd = btn.dataset.cmd;
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      btn.classList.add('down');
      if (mode !== 'play') return;
      if (cmd === 'guard') guard('p' + e.pointerId, true); else act(cmd);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(type => btn.addEventListener(type, e => {
      btn.classList.remove('down');
      if (cmd === 'guard') guard('p' + e.pointerId, false);
    }));
  });
  document.addEventListener('contextmenu', e => e.preventDefault());

  /* ---------- 하는 법: 게임에서 쓰는 그림 그대로 ---------- */
  function help() {
    Sound.init();
    const hero = (x, y, s, action, t, mood, dir = 0) => Draw.hero(x, y, s, { action, t, dir, mood, time: 0 });
    const PICS = {
      slam: () => { hero(42, 106, 0.23, 'roll', 0.03, 'normal', -1); Draw.spoon(92, 108, 76, 62, 0.3); },
      sweep: () => { hero(43, 92, 0.26, 'guard', 1, 'determined'); Draw.spoon(116, 86, 106, 76, 0.22); },
      blob: () => {
        hero(46, 106, 0.28, 'idle', 0, 'scared');
        Draw.oval(80, 34, 22, 20, '#c97f3d', 4, 31);
        Draw.oval(73, 27, 5, 3, '#ffd9a0', 0);
      },
      perfect: () => { Draw.oval(66, 66, 44, 44, '#aee6ff', 0); hero(66, 94, 0.4, 'guard', 0, 'determined'); },
      thrust: () => hero(52, 77, 0.4, 'thrust', Logic.CFG.thrustTime / 2, 'determined'),
    };
    document.querySelectorAll('#help canvas').forEach(cv => {
      const c = cv.getContext('2d');
      c.clearRect(0, 0, cv.width, cv.height);
      Draw.begin(c, 0.1);
      PICS[cv.dataset.pic]();
    });
    $('helpOk').textContent = mode === 'paused' ? '계속하기' : mode === 'over' ? '돌아가기' : '결투 시작!'; // 게임 중이면 하던 판으로, 끝난 뒤면 결과로 돌아간다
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
