// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic, GY = 430, MX = 108, FX = 372, BTN = { y: 566, w: 134, h: 96 };
  const BX = { drink: 92, guard: 240, shoot: 388 };
  const BEST = 'cactus-duel-best', SEEN = 'cactus-duel-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], banner = null;
  let freeze = 0, shake = 0, tick = 0, down = {}, showed = null; // showed: 방금 끝난 한 박의 결과
  let meT = 1, foeT = 1, bye = null; // 자세가 바뀐 뒤 지난 시간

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

  function reset() {
    game = Logic.createGame();
    fx = []; parts = []; banner = null; down = {}; showed = null; bye = null;
    freeze = shake = tick = 0; meT = foeT = 1;
    hello();
  }
  const hello = () => { banner = { str: Logic.FOES[game.foe.kind].name, t: 0, boss: game.foe.kind === 'boss' }; };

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
      $('resultLv').textContent = `이긴 상대 ${ended.beaten} · 최고 연속 ${ended.best}`;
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

  const CALL = { hit: '명중!', big: '대포 명중!!', hurt: '아야!', clash: '맞쐈다!', block: '막았다!', blocked: '막혔다…' };
  function handle(e) {
    const live = mode === 'play';
    if (live) Sound.play(e);
    switch (e.type) {
      case 'choose': meT = 0; if (live) buzz(8); break;
      case 'tell': foeT = 0; break;
      case 'beat': {
        showed = e; meT = foeT = 0;
        const good = ['hit', 'big', 'block', 'clash'].includes(e.kind), x = e.kind === 'hit' || e.kind === 'big' ? FX : e.kind === 'hurt' || e.kind === 'block' ? MX : e.kind === 'clash' ? 240 : FX;
        if (e.kind) popup(CALL[e.kind], 240, 262, e.kind === 'hurt' ? '#ff9fa0' : e.kind === 'big' ? '#ffb3d9' : good ? '#fff27a' : '#cfe6ff', e.kind === 'big' ? 46 : 36, 0.7, true);
        if (e.points) popup('+' + e.points + (e.combo > 1 ? '  연속 ' + e.combo : ''), 240, 300, '#fff', 22, 0.7);
        if (e.mySize || e.foeSize) spray(x, GY - 54, e.kind === 'big' || e.foeSize === 2 ? 34 : 16, ['#6fc3f5', '#d9f2ff', '#fff'], e.kind === 'big' ? 460 : 320);
        if (e.kind === 'hit' || e.kind === 'big') { freeze = e.kind === 'big' ? 0.09 : 0.06; shake = e.kind === 'big' ? 0.2 : 0.1; if (live) buzz([12, 20, 20]); }
        if (e.kind === 'hurt') { freeze = 0.08; shake = 0.2; if (live) { bump('lives', 'hit'); buzz([40, 30, 50]); } }
        break;
      }
      case 'go': popup('시작!', 240, 262, '#fff27a', 40, 0.6, true); break;
      case 'win': popup(e.clean ? '완벽한 승리!' : '이겼다!', 240, 200, e.clean ? '#ffb3d9' : '#fff27a', 44, 1.3, true); popup('+' + e.points, 240, 244, '#fff', 28, 1.3); spray(FX, GY - 60, 28, ['#fff27a', '#ffd1dc', '#fff'], 420, 'star'); break;
      case 'heal': popup('♥ 회복!', MX, 300, '#ff9fb0', 28, 1); if (live) bump('lives', 'bump'); break;
      case 'meet': showed = null; hello(); break;
      case 'over': popup('흠뻑 젖었다…', 240, 200, '#cfe6ff', 40, 1.5, true); if (live) finish(); break;
    }
  }

  /* ---------- 장면 ---------- */
  function scene() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.begin(ctx, time, dpr * view.s);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.s, view.s);
    if (shake > 0) ctx.translate(Math.sin(time * 70) * shake * 16, 0);
    const l = -view.x / view.s - 14, t = -view.y / view.s - 6, { me, foe } = game, show = (game.phase === 'show' || game.over) && showed, k = show ? showed.kind : '';
    Draw.desert(l, t, l + W / view.s + 28, t + H / view.s + 12, game.lv, time);
    const out = l + W / view.s + 100, won = game.phase === 'win', enter = game.phase === 'intro' ? Math.max(0, 1 - game.t / 0.6) : 0, fx0 = FX + enter * (out - FX) + (won ? Math.max(0, game.t - 0.5) * 420 : 0);
    const mine = show ? showed.me : me.act, his = show ? showed.foe : game.phase === 'beat' && game.told ? foe.hint : '';
    const jet = (a, b, size) => Draw.jet(a, b, GY - 50, Math.min(1, game.t / 0.12), size === 2, time);
    if (show && game.t < 0.32) {
      const L0 = MX + 78, R0 = FX - 84, both = showed.mySize && showed.foeSize;
      if (showed.mySize) jet(L0, both ? 240 : showed.foe === 'guard' && showed.mySize === 1 ? FX - 92 : FX - 30, showed.mySize);
      if (showed.foeSize) jet(R0, both ? 240 : showed.me === 'guard' && showed.foeSize === 1 ? MX + 92 : MX + 30, showed.foeSize);
      if (both) Draw.star(240, GY - 58, 34 + Math.sin(time * 40) * 6, '#d9f2ff', 4, time * 6);
    }
    Draw.cactus('me', MX, GY, { act: mine, pop: meT / 0.14, dir: 1, face: k === 'hurt' ? 'hurt' : won || k === 'hit' || k === 'big' ? 'happy' : '', t: time, big: show ? showed.mySize === 2 : me.water === CFG.full, wet: k === 'hurt' ? 1 : 0 });
    Draw.cactus(foe.kind, fx0, GY, { act: won ? '' : his, pop: foeT / 0.14, dir: won && game.t > 0.5 ? 1 : -1, face: won ? 'hurt' : k === 'hit' || k === 'big' ? 'hurt' : k === 'hurt' ? 'happy' : '', t: time, big: show ? showed.foeSize === 2 : foe.water === CFG.full, wet: won || k === 'hit' || k === 'big' ? 1 : 0, hint: !show });
    Draw.drops(MX, GY + 28, me.water, time);
    if (!won && !enter) {
      Draw.drops(FX, GY + 28, foe.water, time);
      const top = GY - { greedy: 116, hasty: 134, shy: 102, mimic: 118, boss: 168 }[foe.kind]; for (let i = 0; i < foe.max; i++) Draw.heart(FX + (i - (foe.max - 1) / 2) * 24, top, 9, i < foe.hp ? '#ff7a8a' : 'rgba(255,255,255,.7)');
    }

    // 이번 박에 남은 시간: 가운데로 모이다가 0이 되면 움직인다
    if (game.phase === 'beat' && mode !== 'title') { const p = clamp(1 - game.t / Logic.beatAt(game.lv, game.beats), 0, 1); Draw.roundBox(90, 482, 300, 16, 8, '#fff', 4); if (p > 0.05) Draw.roundBox(240 - 150 * p, 482, 300 * p, 16, 8, game.told ? '#ff9d7a' : '#ffd95a', 4); }
    if (mode !== 'title') Logic.ACTS.forEach(a => Draw.button(BX[a], BTN.y, BTN.w, BTN.h, a, { on: game.phase === 'beat' && me.act === a, able: Logic.canDo(me, a), full: me.water === CFG.full, down: down[a] || 0, t: time }));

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
      ctx.globalAlpha = clamp((1.5 - banner.t) * 3, 0, 1);
      Draw.text(banner.str, 240, 150, (banner.boss ? 54 : 44) * (1 + Math.max(0, 0.2 - banner.t) * 2), banner.boss ? '#ff9fa0' : '#ffb27a');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function hud() {
    const { score, lv, me } = game;
    const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    if ($('score').textContent !== points(score)) { $('score').textContent = points(score); bump('score', 'bump'); }
    set('lv', 'Lv.' + lv);
    set('lives', '♥'.repeat(me.hp) + '<i>' + '♥'.repeat(CFG.lives - me.hp) + '</i>');
    $('goalBar').style.width = (1 - game.foe.hp / game.foe.max) * 100 + '%';
  }

  function animate(dt) {
    shake = Math.max(0, shake - dt); meT += dt; foeT += dt;
    for (const a in down) down[a] = Math.max(0, down[a] - dt);
    parts = parts.filter(p => { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return (p.t += dt) < p.life; });
    fx = fx.filter(f => (f.t += dt) < f.life);
    if (banner && (banner.t += dt) > 1.5) banner = null;
  }

  // 타이틀 뒤에서 혼자 하기
  function demo() {
    if (game.over || game.lv > 5) { reset(); return; }
    if (game.phase !== 'beat' || !game.told || game.me.act) return;
    const p = game.foe.hint, able = a => Logic.canDo(game.me, a);
    Logic.choose(game, p === 'shoot' ? (able('guard') ? 'guard' : 'shoot') : p === 'drink' && able('shoot') ? 'shoot' : able('drink') ? 'drink' : 'shoot');
  }
  function play(dt) {
    if (mode === 'title') demo();
    Logic.step(game, dt);
    game.events.splice(0).forEach(handle);
    if (mode === 'title') return;
    if (game.phase === 'beat') { const n = Math.min(3, Math.floor(game.t / Logic.beatAt(game.lv, game.beats) * 4)) + game.beats * 4 + game.lv * 400; if (n !== tick) { tick = n; Sound.beat(n); if (n % 4 === 3) Sound.play({ type: 'tick' }); } }
    hud();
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

  /* ---------- 입력: 단추 셋 · 방향키 ---------- */
  function pick(act) {
    down[act] = 0.12;
    if (!Logic.choose(game, act) && game.phase === 'beat') { Sound.play({ type: 'nope' }); popup(act === 'shoot' ? '물이 없어!' : act === 'guard' ? '우산은 두 번까지!' : '물이 가득해!', BX[act], 500, '#ffb0b5', 20, 0.6); }
  }
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0 || mode !== 'play') return;
    const x = (e.clientX - view.x) / view.s, y = (e.clientY - view.y) / view.s;
    if (y > BTN.y - BTN.h / 2 - 14) pick(x < 166 ? 'drink' : x < 314 ? 'guard' : 'shoot');
  });
  document.addEventListener('contextmenu', e => e.preventDefault());
  const KEY = { ArrowLeft: 'drink', KeyA: 'drink', Digit1: 'drink', ArrowDown: 'guard', KeyS: 'guard', Digit2: 'guard', ArrowRight: 'shoot', KeyD: 'shoot', Digit3: 'shoot', Space: 'shoot' };
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
      return;
    }
    if (mode !== 'play' || !KEY[e.code]) return;
    e.preventDefault();
    if (!e.repeat) pick(KEY[e.code]);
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
      Draw.cactus('me', 58, 146, { act: joy ? 'shoot' : '', face: joy ? 'happy' : 'hurt', wet: joy ? 0 : 1, t: 0.5 });
      Draw.cactus('hasty', 262, 146, { dir: -1, act: joy ? 'guard' : 'shoot', face: joy ? '' : 'happy' });
      if (joy) Draw.jet(136, 176, 106, 1, false, 0);
    });
  }
  function help() {
    Sound.init();
    const mini = (x, y, s, fn) => { const c = Draw.now(); c.save(); c.translate(x, y); c.scale(s, s); fn(); c.restore(); };
    const PICS = {
      drink: () => { mini(56, 46, 1.3, () => Draw.cupOf(0, 0)); Draw.drops(56, 96, 1, 0); },
      guard: () => mini(50, 58, 1.05, () => Draw.umbrella(0, 0)),
      big: () => { mini(48, 48, 1.3, () => Draw.gun(0, 0, 1, true)); Draw.drops(56, 96, 3, 0); },
      tell: () => mini(68, 100, 0.8, () => Draw.cactus('hasty', 0, 0, { act: 'shoot', hint: true, dir: -1 })),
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
