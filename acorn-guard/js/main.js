// 게임 루프, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const { CFG } = Logic, BTN = { x: 240, y: 594, w: 210, h: 54 };
  const BEST = 'acorn-guard-best', SEEN = 'acorn-guard-help';

  let game = Logic.createGame();
  let mode = 'title'; // title(뒤에서 자동 플레이) | play | paused | over
  let W = 0, H = 0, dpr = 1, time = 0, last = 0;
  let view = { x: 0, y: 0, s: 1 };

  let fx = [], parts = [], rings = [], banner = null;
  let freeze = 0, shake = 0, pileShake = 0, press = 0, pathFade = 1;
  let held = null;           // 끄는 중인 친구 { slot, x, y, far }
  let cursor = -1, grab = -1; // 키보드로 고른 자리와 들고 있는 자리
  const pop = Array(15).fill(0); // 자리마다 통통 튀는 정도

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

  const music = () => Sound.startMusic(() => Math.min(1.5, 1 + game.wave * 0.035) * (game.acorns < 5 ? 1.15 : 1));

  function reset() {
    game = Logic.createGame();
    fx = []; parts = []; rings = []; banner = null; held = null;
    freeze = shake = pileShake = press = 0; pathFade = 1; cursor = grab = -1;
    pop.fill(0);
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
      $('resultLv').textContent = `${ended.wave}번째 물결 · 쫓아낸 도둑 ${ended.chased}`;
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

  const NAME = { squirrel: '다람쥐', owl: '부엉이', hedgehog: '고슴도치', rabbit: '토끼' };
  const SPARK = { squirrel: '#e8a75c', owl: '#c9b6ee', hedgehog: '#b08a72', rabbit: '#cfe3ff' };
  function handle(e) {
    const live = mode === 'play', [sx, sy] = e.slot === undefined ? [0, 0] : Logic.slotXY(e.slot);
    if (live) Sound.play(e);
    switch (e.type) {
      case 'wave': banner = { str: e.boss ? '대장 곰이다!' : e.wave + '번째 물결', t: 0, boss: e.boss }; break;
      case 'call': pop[e.slot] = 0.4; spray(sx, sy, 8, ['#fff', SPARK[e.kind]], 200); popup(NAME[e.kind] + '!', sx, sy - 40, '#fff', 20, 0.8); if (live) buzz(12); break;
      case 'merge': pop[e.slot] = 0.5; freeze = 0.05; spray(sx, sy, 10 + e.tier * 5, ['#fff27a', '#ffd1dc', '#fff'], 240 + e.tier * 40, 'star'); popup(e.tier === CFG.maxTier ? '최고!!' : '합체!', sx, sy - 44, '#fff27a', 24 + e.tier * 4, 0.9); if (live) buzz([10, 20, 20]); break;
      case 'move': pop[e.slot] = 0.25; break;
      case 'hit': rings.push({ x: e.x, y: e.y, kind: e.kind, r: e.kind === 'hedgehog' || e.kind === 'rabbit' ? CFG.friends[e.kind].area + e.tier * 4 : 14 + e.tier * 3, t: 0 }); if (rings.length > 60) rings.shift(); break;
      case 'chase':
        spray(e.x, e.y, e.kind === 'bear' ? 34 : 6, ['#fff', '#ffe9b8', '#e8a75c'], e.kind === 'bear' ? 460 : 190, e.kind === 'bear' ? 'star' : '');
        popup(e.back ? '되찾았다!' : '+' + e.drop, e.x, e.y - 24, e.back ? '#fff27a' : '#ffcf8a', e.back ? 26 : 19, 0.7);
        if (e.kind === 'bear') { popup('곰을 쫓아냈다!', 240, 300, '#fff27a', 42, 1.2, true); shake = 0.15; }
        break;
      case 'steal': pileShake = 0.5; popup('앗! -' + e.n, CFG.pile[0], CFG.pile[1] - 60, '#ff9fa0', 30, 0.9); if (live) { bump('lives', 'hit'); buzz([40, 30, 40]); } break;
      case 'escape': popup('메롱~', e.y < 0 ? 0 : game.path.pts[1][0], e.y - 30, '#cfe6ff', 24, 0.9); break;
      case 'calm': if (e.clean) { popup('완벽하게 지켰다!', 240, 290, '#ffd1dc', 36, 1.1, true); popup(`+${CFG.clean} 도토리`, 240, 332, '#ffcf8a', 26, 1.1, true); } break;
      case 'route': pathFade = 0; popup('길이 바뀌었다!', 240, 380, '#fff27a', 34, 1.4, true); break;
      case 'over': popup('도토리가 없다…', 240, 300, '#cfe6ff', 40, 1.5, true); if (live) finish(); break;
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
    const l = -view.x / view.s - 12, t = -view.y / view.s - 6, able = game.acorns > Logic.price(game) && game.slots.includes(null);
    Draw.wood(l, t, l + W / view.s + 24, t + H / view.s + 12, Math.floor(game.wave / 3), game.path.pts, time, pathFade);
    Draw.pile(CFG.pile[0], CFG.pile[1], game.acorns, time, pileShake);

    const from = held && held.moved ? held.slot : grab, lift = from >= 0 ? game.slots[from] : null, over = held && held.moved ? slotAt(held.x, held.y) : cursor;
    const spotF = lift || (cursor >= 0 && game.slots[cursor]), spotAt = lift && over >= 0 ? over : lift ? from : cursor;
    if (spotF && spotAt >= 0) { const [x, y] = Logic.slotXY(spotAt), r = Logic.reach(spotF); ctx.globalAlpha = 0.25; Draw.dot(x, y, r, '#fff'); ctx.globalAlpha = 1; }
    game.slots.forEach((f, i) => {
      const [x, y] = Logic.slotXY(i), same = lift && f && i !== from && f.kind === lift.kind && f.tier === lift.tier && f.tier < CFG.maxTier;
      if (same) { ctx.globalAlpha = 0.5 + Math.sin(time * 10) * 0.3; Draw.dot(x, y, 34, '#fff27a'); ctx.globalAlpha = 1; }
      if (i === cursor || i === over) { ctx.globalAlpha = 0.6; Draw.dot(x, y, 33, '#fff'); ctx.globalAlpha = 1; }
      Draw.pic('stump', x, y + 8, 0.92);
    });
    game.thieves.slice().sort((a, b) => a.y - b.y).forEach(o => Draw.thief(o, time, Logic.hidden(o)));
    game.slots.forEach((f, i) => {
      if (!f || i === from) return;
      const [x, y] = Logic.slotXY(i);
      Draw.friend(x, y, f, { t: time, act: f.act === undefined ? 9 : game.time - f.act, sq: Math.sin(pop[i] * 22) * pop[i] * 0.5 });
    });
    rings.forEach(q => {
      const k = q.t / 0.25; ctx.globalAlpha = (1 - k) * 0.75;
      if (q.kind === 'rabbit') Draw.text('♪', q.x, q.y - 20 - k * 20, 26, '#cfe3ff');
      ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (0.4 + k * 0.6), 0, 7); ctx.lineWidth = 5 * (1 - k) + 1; ctx.strokeStyle = SPARK[q.kind]; ctx.stroke(); ctx.globalAlpha = 1;
    });
    game.shots.forEach(s => {
      if (s.kind === 'squirrel') Draw.oval(s.x, s.y, 5 + s.tier, 5 + s.tier, '#c98d5a', 2.6, 1);
      else if (s.kind === 'owl') Draw.poly([[s.x - 9 - s.tier, s.y], [s.x, s.y - 6], [s.x + 9 + s.tier, s.y], [s.x, s.y + 6]], '#d9caf5', 3, 1);
      else if (s.kind === 'hedgehog') Draw.star(s.x, s.y, 9 + s.tier, '#b08a72', 2.6, time * 20);
      else Draw.text('♪', s.x, s.y, 22 + s.tier * 2, '#cfe3ff');
    });
    if (lift) { const [x, y] = held && held.moved ? [held.x, held.y] : Logic.slotXY(cursor >= 0 ? cursor : from); Draw.friend(x, y - 10, lift, { t: time, lift: 6 }); }

    // 친구 부르기 단추
    const q = press > 0 ? 3 : 0, { x, y, w, h } = BTN;
    Draw.roundBox(x - w / 2, y - h / 2 + 5, w, h, 18, '#5b3a32', 4);
    Draw.roundBox(x - w / 2, y - h / 2 + q, w, h, 18, able ? '#ffd1dc' : '#ddd3cc', 4);
    ctx.font = '900 21px "Jua","Malgun Gothic",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = able ? '#5b3a32' : '#978a83';
    ctx.fillText('친구 부르기', x - 32, y + q + 1); ctx.fillText(Logic.price(game), x + 82, y + q + 1);
    Draw.pic('acorn', x + 56, y + q, 0.6);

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
      Draw.text(banner.str, 240, 240, 46 * (1 + Math.max(0, 0.2 - banner.t) * 2), banner.boss ? '#ff9fa0' : '#ffb27a');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  const NUT = '<svg viewBox="0 0 28 32" width="17" height="19" aria-hidden="true" style="vertical-align:-3px;margin-right:4px"><path d="M4 13q0 14 10 17 10-3 10-17z" fill="#e8a75c" stroke="#5b3a32" stroke-width="3"/><path d="M14 6V2M2 13Q3 5 14 5t12 8q-12 5-24 0z" fill="#94623f" stroke="#5b3a32" stroke-width="3" stroke-linejoin="round"/></svg>';
  function hud() {
    const { score, wave, acorns } = game, all = CFG.count + CFG.countUp * (wave - 1);
    const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    if ($('score').textContent !== points(score)) { $('score').textContent = points(score); }
    set('lv', '물결 ' + Math.max(1, wave));
    set('lives', NUT + acorns);
    $('goalBar').style.width = (game.phase === 'wave' ? clamp(1 - (game.queue.length + game.thieves.length) / Math.min(CFG.countMax, all), 0, 1) : 1) * 100 + '%';
  }

  function animate(dt) {
    shake = Math.max(0, shake - dt); pileShake = Math.max(0, pileShake - dt); press = Math.max(0, press - dt); pathFade = Math.min(1, pathFade + dt * 1.2);
    pop.forEach((v, i) => { pop[i] = Math.max(0, v - dt); });
    parts = parts.filter(p => { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return (p.t += dt) < p.life; });
    fx = fx.filter(f => (f.t += dt) < f.life);
    rings = rings.filter(r => (r.t += dt) < 0.25);
    if (banner && (banner.t += dt) > 1.3) banner = null;
  }

  let demoT = 0;
  // 타이틀 뒤에서 혼자 하기
  function demo(dt) {
    if ((demoT += dt) < 0.9) return;
    demoT = 0;
    for (let a = 0; a < 15; a++) for (let b = a + 1; b < 15; b++) { const p = game.slots[a], q = game.slots[b]; if (p && q && p.kind === q.kind && p.tier === q.tier && p.tier < 5) { Logic.move(game, a, b); return; } }
    game.acorns = Math.max(game.acorns, 20); Logic.call(game);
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
      if (freeze > 0) freeze -= dt; else if (mode !== 'over') play(dt);
    }
    scene();
    requestAnimationFrame(frame);
  }

  /* ---------- 입력: 누르기 · 끌기 · 방향키와 스페이스 ---------- */
  function slotAt(x, y) {
    let best = -1, d = 44;
    for (let i = 0; i < 15; i++) { const [a, b] = Logic.slotXY(i), q = Math.hypot(a - x, b - y); if (q < d) { d = q; best = i; } }
    return best;
  }
  function call(slot) {
    if (Logic.call(game, slot) >= 0) return;
    Sound.play({ type: 'nope' });
    const full = !game.slots.includes(null);
    popup(full ? '자리가 없어!' : '도토리가 모자라!', 240, 548, '#ffb0b5', 24, 0.7);
  }
  const pos = e => [(e.clientX - view.x) / view.s, (e.clientY - view.y) / view.s];
  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button > 0 || held || mode !== 'play') return;
    const [x, y] = pos(e), slot = slotAt(x, y);
    cursor = grab = -1;
    if (Math.abs(x - BTN.x) < BTN.w / 2 + 6 && Math.abs(y - BTN.y) < BTN.h / 2 + 8) { press = 0.12; if (freeze <= 0.2) call(-1); return; }
    if (slot < 0) return;
    held = { id: e.pointerId, slot, x, y, x0: x, y0: y, moved: false, friend: game.slots[slot] };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 이미 뗀 손가락 */ }
  });
  canvas.addEventListener('pointermove', e => {
    if (!held || e.pointerId !== held.id) return;
    [held.x, held.y] = pos(e);
    if (held.friend && Math.hypot(held.x - held.x0, held.y - held.y0) > 10) held.moved = true;
  });
  canvas.addEventListener('pointerup', e => {
    if (!held || e.pointerId !== held.id) return;
    const h = held; held = null;
    if (mode !== 'play' || game.slots[h.slot] !== h.friend) return;
    if (h.moved) { const to = slotAt(h.x, h.y); if (to >= 0) Logic.move(game, h.slot, to); } else if (!h.friend) call(h.slot); else { cursor = h.slot; pop[h.slot] = 0.2; } // 친구를 누르면 사거리를 보여 준다
  });
  canvas.addEventListener('pointercancel', () => { held = null; });
  document.addEventListener('contextmenu', e => e.preventDefault());
  const KEY = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1, ArrowUp: -5, KeyW: -5, ArrowDown: 5, KeyS: 5 };
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
      return;
    }
    if (mode !== 'play') return;
    if (KEY[e.code]) {
      e.preventDefault();
      const d = KEY[e.code], c = cursor < 0 ? 7 : cursor;
      cursor = cursor < 0 ? 7 : Math.abs(d) === 1 ? Math.floor(c / 5) * 5 + (c % 5 + d + 5) % 5 : (c + d + 15) % 15;
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      if (cursor < 0) cursor = 7;
      if (grab >= 0 && game.slots[grab]) { if (grab !== cursor) Logic.move(game, grab, cursor); grab = -1; } else if (game.slots[cursor]) grab = cursor; else call(cursor);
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
      Draw.pic('squirrel', 52, 88, 1.15); Draw.pic('rabbit', 268, 90, 1.15);
      for (let i = 0; i < (joy ? 6 : 1); i++) Draw.pic('acorn', 160 + [-36, 0, 36, -18, 18, 0][i], 122 - [0, 0, 0, 30, 30, 60][i], 1);
      Draw.pic('raccoon', joy ? 206 : 118, joy ? 44 : 60, 1, joy ? 0.2 : -0.1, joy ? -1 : 1);
    });
  }
  function help() {
    Sound.init();
    const PICS = {
      call: () => { Draw.pic('stump', 44, 70, 1.35); Draw.pic('acorn', 88, 32, 0.95, 0.2); },
      merge: () => { Draw.friend(30, 58, { kind: 'squirrel', tier: 1, look: 1 }); Draw.friend(82, 58, { kind: 'squirrel', tier: 1, look: -1 }); },
      thief: () => { Draw.pic('raccoon', 54, 70, 1.25); Draw.pic('acorn', 54, 20, 0.8); },
      pile: () => { [[30, 78], [56, 78], [82, 78], [43, 54], [69, 54], [56, 30]].forEach(([x, y]) => Draw.pic('acorn', x, y, 0.85)); },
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
