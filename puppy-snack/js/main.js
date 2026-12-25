// 게임 루프, 화면 배치, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const BEST = 'puppy-snack-best', SEEN = 'puppy-snack-help';
  const CRUMBS = [['#d99a55', '#7a4a30'], ['#f08a72', '#ffc2b0'], ['#fff', '#ffb7c5', '#f0606e'], ['#fffaf0', '#e8d9c0']];

  let game = Logic.createGame();
  let mode = 'title'; // title | play | paused | over
  let W = 0, H = 0, view = { s: 1, x: 0, y: 0 };
  let time = 0, last = 0;
  let fx = [], parts = [], banner = null;
  let shake = 0, flash = 0, freeze = 0, squash = 0, smug = 0, hop = 0, bounce = 0, punch = 0;
  let chew = 0, munchAt = 0, tickAt = 0, face = 0, shown = 0, kind = 0;
  const held = new Set(); // 누르고 있는 손가락과 키

  const readBest = () => { try { return +localStorage.getItem(BEST) || 0; } catch (e) { return 0; } };
  const writeBest = v => { try { localStorage.setItem(BEST, v); } catch (e) { /* 저장 불가 환경 */ } };
  const num = v => v.toLocaleString('ko-KR');

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    // 세계의 y 75~645가 점수판 아래에 다 들어오게 한다
    const top = Math.max(58, $('hud').getBoundingClientRect().bottom + 6);
    const s = Math.min(W / 400, (H - top) / 572);
    view = { dpr, s, x: (W - 400 * s) / 2, y: top + (H - top - 572 * s) * 0.45 - 75 * s };
  }

  /* ---------- 흐름 ---------- */
  function show(name) {
    ['notes', 'title', 'help', 'pause', 'result'].forEach(id => { $(id).hidden = id !== name; });
    if (name === null && document.activeElement) document.activeElement.blur(); // Space가 숨은 버튼을 누르지 않게
  }

  function title() {
    const best = readBest();
    $('titleBest').hidden = !best;
    $('titleBest').textContent = '최고 ' + num(best) + '점';
    show('title');
    $('startBtn').focus();
  }

  const music = () => Sound.startMusic(() => ({ rate: Math.min(1.7, 1 + (game.lv - 1) * 0.06), hush: Logic.turned(game) > 0.05 }));

  function start() {
    Sound.init();
    game = Logic.createGame();
    game.events.length = 0;
    fx = []; parts = []; banner = null; held.clear();
    shake = flash = freeze = squash = smug = hop = bounce = punch = face = shown = kind = 0;
    mode = 'play';
    show(null);
    $('hud').hidden = false;
    resize();
    hud();
    music();
  }

  function pause() {
    if (mode !== 'play') return;
    mode = 'paused';
    held.clear();
    Logic.drop(game);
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
    held.clear();
    Sound.stopMusic();
    const ended = game, best = readBest(), record = game.score > best;
    if (record) writeBest(game.score);
    setTimeout(() => {
      if (mode !== 'over' || game !== ended) return;
      $('resultScore').textContent = num(ended.score) + '점';
      $('resultInfo').textContent = `레벨 ${ended.lv} · 접시 ${ended.plates}개 · 아슬아슬 ${ended.bestStreak}연속`;
      $('resultBest').textContent = record ? '✨ 최고 기록 ✨' : '최고 ' + num(best) + '점';
      portrait('resultFace', record ? 'smug' : 'scared');
      show('result');
      $('again').focus();
    }, 1300);
  }

  /* ---------- 이벤트 → 연출 ---------- */
  function popup(str, x, y, color, size = 28) { fx.push({ str, x, y, color, size, t: 0 }); }

  function spray(x, y, n, colors, power) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.35 + Math.random()) * power;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.5,
        r: 2.5 + Math.random() * 4.5, color: colors[i % colors.length], t: 0, life: 0.35 + Math.random() * 0.3 });
    }
  }

  function buzz(ms) {
    if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(ms);
  }

  function replay(id, name) {
    const el = $(id);
    el.classList.remove(name);
    void el.offsetWidth;
    el.classList.add(name);
  }

  function handle(e) {
    Sound.play(e);
    switch (e.type) {
      case 'bite': squash = 0.6; munchAt = 0; break;
      case 'gulp':
        if (!e.gain) break;
        squash = 1; smug = 0.8;
        replay('score', 'bump');
        popup('+' + num(e.gain), 200, 392, e.close ? '#fff27a' : '#fff', Math.min(46, 24 + e.gain / 40));
        if (e.close) {
          spray(200, 440, 20, ['#fff27a', '#ff9fb2', '#fff'], 330);
          popup(e.streak > 1 ? `아슬아슬! ${e.streak}연속` : '아슬아슬!', 200, 345, '#ff9fb2', 32 + Math.min(8, e.streak));
          punch = 1;
          buzz(25);
        } else buzz(10);
        break;
      case 'plate':
        kind = game.plates % 4; bounce = 1;
        popup('싹싹!', 200, 560, '#c8ffb0', 32);
        spray(200, 580, 12, ['#fff', '#8fd9a8', '#fff27a'], 260);
        break;
      case 'twitch': hop = 1; popup('?!', 278, 108, '#fff27a', 40); break;
      case 'whip': hop = 0.6; popup('홱!', 278, 108, '#ff8a95', 40); break;
      case 'caught':
        freeze = 0.18; shake = 6; flash = 0.35; hop = 1; buzz(120);
        popup('딱 걸렸다!', 200, 330, '#ff8a95', 40);
        if (e.lost) popup('-' + num(e.lost), 200, 392, '#ff8a95', 28);
        spray(200, 470, 14, CRUMBS[kind], 300);
        replay('hearts', 'hit');
        break;
      case 'late':
        bounce = 1; shake = 4; flash = 0.25; buzz(80);
        kind = (kind + 1) % 4;
        popup('간식 치웠다!', 200, 560, '#ff8a95', 34);
        replay('hearts', 'hit');
        break;
      case 'heal': popup('♥', 200, 430, '#ff7d9c', 60); replay('hearts', 'hit'); break;
      case 'meow': popup('야옹!!', 72, 385, '#ffb27a', 38); shake = 3; break;
      case 'level': banner = { lv: e.lv, t: 0 }; break;
      case 'over': finish(); break;
    }
  }

  const drain = () => { game.events.splice(0).forEach(handle); };

  /* ---------- 장면 ---------- */
  function catUp() {
    const c = game.cat, k = Math.min(1, c.t / c.dur);
    if (c.state === 'come') return 1 - (1 - k) ** 3;
    return c.state === 'watch' ? 1 : c.state === 'go' ? 1 - k * k : 0;
  }

  function mood() {
    const state = game.owner.state;
    if (mode === 'over' || state === 'scold') return 'scared';
    if (game.eating) return 'eat';
    if (Logic.turned(game) > 0.7) return 'innocent';
    if (smug > 0) return 'smug';
    return game.cat.state === 'watch' ? 'wary' : 'idle';
  }

  function scene() {
    const { dpr, s, x, y } = view, m = mood();
    const sx = shake > 0.3 ? (Math.random() - 0.5) * shake : 0, sy = shake > 0.3 ? (Math.random() - 0.5) * shake : 0;
    const z = s * (1 + punch * 0.025);
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (x + sx - 200 * (z - s)), dpr * (y + sy - 440 * (z - s)));
    const left = -x / s - 20, right = (W - x) / s + 20, top = -y / s - 20, bottom = (H - y) / s + 20;
    Draw.begin(ctx, time);
    Draw.room(left, right, top, bottom);
    const state = game.owner.state;
    Draw.owner({ turned: face, mad: state === 'scold', hop: Math.sin(hop * Math.PI) * 14, work: state === 'away' });
    Draw.dog({ mood: m, puff: game.eating ? (Logic.mult(game) - 1) / (Logic.CFG.multMax - 1) : 0, squash: Math.sin(squash * Math.PI) * 0.9, chew });
    Draw.cat(catUp(), Math.min(1, game.cat.alarm / Logic.CFG.catAlarm), game.cat.state === 'watch');
    Draw.table(left, right, bottom);
    if (m !== 'eat') Draw.paws(m === 'smug' ? 4 : 0);
    Draw.plate(kind, game.snack / Logic.CFG.snack, game.left / game.limit, Math.sin(bounce * Math.PI));
    if (game.eating) {
      const k = Logic.mult(game), full = k >= Logic.CFG.multMax;
      Draw.text('×' + k.toFixed(1), 322, 415 + Math.sin(chew) * 2, 22 + k * 4, full ? '#ff9fb2' : '#fff27a');
    }
    parts.forEach(p => {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      Draw.crumb(p.x, p.y, p.r, p.color);
    });
    fx.forEach(f => {
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, f.t - 0.55) * 3);
      Draw.text(f.str, f.x, f.y - f.t * 40, f.size * (1 + Math.max(0, 0.12 - f.t) * 4), f.color);
    });
    if (banner) {
      ctx.globalAlpha = Math.max(0, Math.min(1, (1.6 - banner.t) * 3));
      Draw.text('레벨 ' + banner.lv + '!', 200, 300, 46 * (1 + Math.max(0, 0.2 - banner.t) * 2), '#fff27a');
    }
    ctx.globalAlpha = 1;
    if (flash > 0) { ctx.fillStyle = `rgba(255,70,90,${flash})`; ctx.fillRect(left, top, right - left, bottom - top); }
  }

  // 타이틀과 결과 카드의 얼굴
  function portrait(id, m) {
    const c = $(id).getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 360, 300);
    c.setTransform(1.5, 0, 0, 1.5, -140, -525);
    Draw.begin(c, 0.3);
    Draw.dog({ mood: m, puff: 0, squash: 0, chew: 0 });
  }

  function hud() {
    const max = Logic.CFG.hearts;
    $('hearts').textContent = '❤️'.repeat(Math.max(0, game.hearts)) + '🤍'.repeat(max - Math.max(0, game.hearts));
    $('score').textContent = num(Math.round(shown));
    $('lv').textContent = 'Lv.' + game.lv;
    const from = Logic.levelAt(game.lv).goal, to = Logic.levelAt(game.lv + 1).goal;
    $('goalBar').style.width = Math.min(1, (game.plates + 1 - game.snack / Logic.CFG.snack - from) / (to - from)) * 100 + '%';
  }

  const fade = (v, dt, sec) => Math.max(0, v - dt / sec);

  function play(dt) {
    Logic.update(game, dt);
    drain();
    if (game.eating) {
      const k = Logic.mult(game);
      chew += dt * (20 + k * 3);
      if ((munchAt -= dt) <= 0) {
        munchAt = 0.19 - k * 0.014;
        Sound.play({ type: 'munch', mult: k });
        spray(200, 482, 3, CRUMBS[kind], 150 + k * 25);
      }
    }
    // 접시 시간이 얼마 안 남으면 똑딱
    if (game.left / game.limit < 0.3 && game.owner.state !== 'scold' && (tickAt -= dt) <= 0) { tickAt = 0.33; Sound.play({ type: 'tick' }); }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (freeze > 0) freeze -= dt;
    else if (mode !== 'paused') {
      time += dt;
      if (mode === 'play') play(dt);
      // 돌아보는 건 그대로, 되돌아가는 것만 부드럽게
      const t = Logic.turned(game);
      face = t >= face ? t : Math.max(t, face - dt * 6);
      shown = Math.abs(game.score - shown) < 1 ? game.score : shown + (game.score - shown) * Math.min(1, dt * 12);
      shake *= Math.pow(0.001, dt);
      flash = fade(flash, dt, 0.7); squash = fade(squash, dt, 0.25); punch = fade(punch, dt, 0.2);
      hop = fade(hop, dt, 0.3); bounce = fade(bounce, dt, 0.35); smug = Math.max(0, smug - dt);
      if (banner && (banner.t += dt) > 1.6) banner = null;
      fx = fx.filter(f => (f.t += dt) < 0.9);
      parts = parts.filter(p => {
        p.vy += 1000 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        return (p.t += dt) < p.life;
      });
      hud();
    }
    scene();
    requestAnimationFrame(frame);
  }

  /* ---------- 입력: 꾹 누르기 하나 ---------- */
  function down(id) {
    if (mode !== 'play' || held.has(id)) return;
    held.add(id);
    if (held.size === 1) { Logic.press(game); drain(); }
  }
  function up(id) {
    if (!held.delete(id) || held.size || mode !== 'play') return;
    Logic.release(game); drain();
  }

  canvas.addEventListener('pointerdown', e => {
    Sound.init(); // 브라우저가 소리를 멈춰 뒀으면 누를 때 다시 깨운다
    e.preventDefault();
    if (e.button) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 이미 뗀 손가락 */ }
    down(e.pointerId);
  });
  ['pointerup', 'pointercancel'].forEach(type => canvas.addEventListener(type, e => up(e.pointerId)));
  document.addEventListener('contextmenu', e => e.preventDefault());

  window.addEventListener('keydown', e => {
    // 누른 채로 끝나도 결과 화면의 버튼이 저절로 눌리지 않게
    if (e.code === 'Space' && e.repeat) { e.preventDefault(); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
    } else if (e.code === 'KeyM' && !e.repeat) mute();
    else if (e.code === 'Space' && mode === 'play') {
      e.preventDefault();
      down('Space');
    }
  });
  window.addEventListener('keyup', e => {
    if (e.code !== 'Space') return;
    if (held.has('Space')) e.preventDefault();
    up('Space');
  });

  function mute() {
    Sound.init();
    $('muteBtn').textContent = Sound.toggleMute() ? '🔇' : '🔊';
  }

  $('notesOk').onclick = title;
  /* ---------- 하는 법: 게임에서 쓰는 그림 그대로 ---------- */
  function help() {
    Sound.init();
    const dog = (mood, puff) => Draw.dog({ mood, puff, squash: 0, chew: 1 });
    const owner = (turned, mad) => Draw.owner({ turned, mad, hop: 0, work: false });
    // [가운데 x, y, 배율, 그리기]
    const PICS = {
      eat: [211, 462, 0.5, () => dog('eat', 0.5)],
      look: [200, 150, 0.7, () => owner(1, true)],
      close: [200, 150, 0.7, () => owner(0.8, false)],
      plate: [200, 602, 0.5, () => Draw.plate(0, 0.6, 0.25, 0)],
      cat: [58, 476, 0.72, () => Draw.cat(1, 0.65, true)],
    };
    document.querySelectorAll('#help canvas').forEach(cv => {
      const c = cv.getContext('2d'), [x, y, s, paint] = PICS[cv.dataset.pic];
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, cv.width, cv.height);
      c.setTransform(s, 0, 0, s, 56 - x * s, 56 - y * s);
      Draw.begin(c, 0.1);
      paint();
    });
    $('helpOk').textContent = mode === 'paused' ? '계속하기' : mode === 'over' ? '돌아가기' : '간식 먹기!'; // 게임 중이면 하던 판으로, 끝난 뒤면 결과로 돌아간다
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
  $('pauseBtn').onclick = pause;
  $('muteBtn').onclick = e => { mute(); e.currentTarget.blur(); };
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('resize', resize);

  resize();
  portrait('titleFace', 'innocent');
  $('notesOk').focus();
  requestAnimationFrame(frame);
})();
