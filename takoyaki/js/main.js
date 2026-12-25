// 게임 루프, 화면 배치, 연출, 입력
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const BEST = 'takoyaki-best', SEEN = 'takoyaki-help';

  let game = Logic.createGame();
  let mode = 'title'; // title | play | paused | over
  let W = 0, H = 0, time = 0, last = 0, flash = 0, shake = 0;
  let view = {};
  let fx = [], parts = [], fliers = [], squash = new Map();
  let banner = null; // 레벨 업 안내
  const strokes = new Map(); // pointerId → { x, y, at }
  const actors = new Map(); // 손님 id → 화면 속 손님
  let coins = [], shown = 0; // 날아가는 동전, 화면에 보이는 매출 (손님이 낸 만큼만 오른다)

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
      const home = slotX(q);
      actors.set(q.id, a = { q, x: W + 50, home, state: 'wait', t: 0, bill: 0, pending: 0, chomp: 0, bob: 0 });
    }
    return a;
  }

  // 손님이 설 자리. 단체손님이 오면 가운데를 내주고 다른 손님은 밖에서 기다린다
  function slotX(q) {
    if (q.party) return W / 2;
    if (Logic.party(game)) return W + 70;
    const i = game.queue.indexOf(q);
    return custPos(i < 0 ? game.queue.length : i)[0];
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
        if (game.queue.includes(a.q)) moving = walk(a, a.home = slotX(a.q), Math.max(480, W * 0.9), dt);
      } else if (a.t === 0 && Math.abs(a.x - a.home) > 3) {
        moving = walk(a, a.home, Math.max(480, W * 0.9), dt); // 오자마자 다 받은 손님도 일단 자리까지는 온다
      } else if (a.pending === 0 && a.chomp === 0) {
        // 다 받았거나 화난 손님은 먹은 값을 내고 왼쪽으로 나간다
        if (a.bill) pay(a);
        a.t += dt;
        if (a.t > 0.4) moving = walk(a, -80, Math.max(300, W * 0.6), dt);
        if (a.x <= -60) actors.delete(id);
      }
      const hop = a.state === 'happy' && a.t > 0 && a.t <= 0.4 ? Math.sin(a.t / 0.4 * Math.PI) * 18 : 0;
      a.bob = moving ? Math.abs(Math.sin(time * 15 + id)) * 7 : hop;
    });
  }

  function pay(a) {
    const card = $('money').getBoundingClientRect();
    const to = [card.left + card.width / 2, card.top + card.height / 2];
    const n = Math.max(3, Math.min(a.q.party ? 20 : 8, Math.round(a.bill / 600)));
    const part = Math.floor(a.bill / n);
    for (let i = 0; i < n; i++)
      coins.push({ from: [a.x, view.custY], to, value: i ? part : a.bill - part * (n - 1), t: -i * 0.07 });
    popup('+' + won(a.bill), a.x + view.custR, view.custY + 6, '#fff27a', 20);
    a.bill = 0;
  }

  function updateCoins(dt) {
    coins = coins.filter(c => {
      if ((c.t += dt) < 0.45) return true;
      shown += c.value;
      Sound.play({ type: 'coin' });
      const el = $('money');
      el.classList.remove('bump');
      void el.offsetWidth;
      el.classList.add('bump');
      hud();
      return false;
    });
  }

  function drawActors() {
    const counter = view.top - 22, r = view.custR;
    const list = [...actors.values()].sort((a, b) => (a.state === 'wait') - (b.state === 'wait') || b.x - a.x);
    for (const a of list) {
      const i = game.queue.indexOf(a.q), front = i === 0 && a.state === 'wait';
      const k = Math.max(0, a.q.patience / a.q.max);
      const arrived = i >= 0 && Math.abs(a.x - slotX(a.q)) < 8;
      const mood = a.chomp > 0 ? 'eat' : a.state === 'angry' || (a.state === 'wait' && k < 0.25) ? 'angry'
        : a.state === 'happy' ? 'joy' : front && arrived ? 'want' : k < 0.55 ? 'flat' : 'happy';
      const shiver = a.state === 'wait' && k < 0.25 ? Math.sin(time * 40) * 2 : 0;
      const y = view.custY - a.bob;
      ctx.save();
      ctx.beginPath();
      ctx.rect(-100, 0, W + 200, counter);
      ctx.clip();
      if (a.q.party) // 셋이 몰려온다
        for (const side of [-1, 1])
          Draw.customer(a.x + shiver + side * r * 2.3, y + r * 0.2, r * 0.85, (a.q.look + side * 9 + Logic.CFG.looks) % Logic.CFG.looks, a.q.id + side * 3, { mood, chomp: a.chomp });
      const size = a.q.party ? r * 1.1 : a.q.muk ? r * 1.2 : r;
      Draw.customer(a.x + shiver, y, size, a.q.look, a.q.id, { mood, chomp: a.chomp, noGlasses: a.q.picky });
      if (a.q.picky) Draw.shades(a.x + shiver, y + r * 0.1, r);
      if (a.q.muk) Draw.bib(a.x + shiver, y, size, a.q.round);
      ctx.restore();
      const left = a.q.want - a.q.got + a.pending;
      if (a.state !== 'angry' && left > 0) {
        if (a.q.party) Draw.partyBubble(a.x, y - r * 1.35, left, a.q.want * Logic.CFG.partyTip);
        else Draw.bubble(a.x, y - size * 1.28, left, front, k < 0.25, a.q.picky);
      }
      if (a.state === 'wait' && a.x < W) {
        Draw.patience(a.x, counter + 8, r * (a.q.party ? 7 : 2.2), k);
        if (a.q.party || a.q.muk) Draw.text(Math.ceil(Math.max(0, a.q.patience)) + '초', a.x, counter + 14, 22, k < 0.25 ? '#ff8a95' : '#fff');
      }
    }
  }

  /* ---------- 흐름 ---------- */
  function show(name) {
    ['notes', 'title', 'help', 'pause', 'result'].forEach(id => $(id).hidden = id !== name);
  }

  const music = () => Sound.startMusic(() => Math.min(1.6, Logic.speed(game)));

  function start() {
    Sound.init();
    game = Logic.createGame();
    mode = 'play'; fx = []; parts = []; fliers = []; squash.clear(); strokes.clear(); actors.clear(); coins = []; shown = 0; banner = null; flash = shake = 0;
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
    coins = []; shown = game.money; hud(); // 아직 안 낸 값까지 마저 정산
    actors.forEach(a => a.bill = 0);
    strokes.clear();
    Sound.stopMusic();
    const money = game.money, best = readBest();
    if (money > best) writeBest(money);
    const ended = game;
    setTimeout(() => {
      if (mode !== 'over' || game !== ended) return;
      $('resultMoney').textContent = won(money);
      $('resultLv').textContent = '레벨 ' + ended.lv;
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
      case 'arrive':
        actor(e.who);
        if (e.who.party) {
          Sound.play({ type: 'party' });
          popup('단체손님!', W / 2, view.y - 4, '#fff27a', 38);
        } else if (e.who.muk) {
          Sound.play({ type: 'party' });
          popup('먹방 손님!', W / 2, view.y - 4, '#ffb27a', 38);
        } else if (e.who.picky) popup('노릇한 것만!', W / 2, view.y - 4, '#fff27a', 30);
        break;
      case 'serve': {
        const a = actors.get(e.id);
        if (!a) break;
        a.pending++;
        a.bill += e.value;
        fly(e, a);
        break;
      }
      case 'store': fly(e, [view.trayX + 16 + (game.tray.length - 1) * 24, view.trayY]); break;
      case 'waste': fly(e, [at[0], H + 40]); break;
      case 'happy': {
        const a = actors.get(e.id);
        if (!a) break;
        a.state = 'happy';
        a.bill += e.tip;
        popup('♥', a.x, view.custY - view.custR, '#ff7d9c', 40);
        if (e.tip) popup('대박!', W / 2, view.y - 4, '#fff27a', 46);
        break;
      }
      case 'burn': spray(at[0], at[1], 12, ['#2a2024', '#57505a'], 260); popup('앗!', at[0], at[1] - view.s * 0.4, '#ff8a95', 30); break;
      case 'angry': {
        const a = actors.get(e.id);
        if (a) { a.state = 'angry'; popup('흥!', a.x, view.custY - view.custR, '#ff8a95', 34); }
        break;
      }
      case 'partygone': { // 먹은 값은 내고 화내며 간다
        const a = actors.get(e.id);
        if (a) { a.state = 'angry'; popup('실패…', W / 2, view.y - 4, '#ff8a95', 40); }
        break;
      }
      case 'bite': { // 먹방: 한 접시 비울 때마다 바로 계산
        const a = actors.get(e.id);
        if (!a) break;
        a.bill += e.tip;
        pay(a);
        popup('더 줘!', a.x, view.custY - view.custR * 1.6, '#ffb27a', 30);
        break;
      }
      case 'full': {
        const a = actors.get(e.id);
        if (a) { a.state = 'happy'; popup('배불러~', a.x, view.custY - view.custR, '#c8ffb0', 32); }
        break;
      }
      case 'snub': { // 덜 노릇한 건 쳐다보지도 않는다
        const a = actors.get(e.id);
        if (a && time - (a.snubbed || 0) > 1.2) { a.snubbed = time; popup('흥, 덜 익었어', a.x, view.custY, '#ffd0d0', 18); }
        break;
      }
      case 'hurt':
        flash = 0.4; shake = 6; buzz(120);
        $('hearts').classList.remove('hit');
        void $('hearts').offsetWidth;
        $('hearts').classList.add('hit');
        break;
      case 'grow': layout(); break;
      case 'level': banner = { lv: e.lv, t: 0 }; break;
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
    coins.forEach(c => {
      if (c.t < 0) return;
      const k = c.t / 0.45, e = k * k;
      Draw.coin(c.from[0] + (c.to[0] - c.from[0]) * e, c.from[1] + (c.to[1] - c.from[1]) * e - Math.sin(k * Math.PI) * 30, 10);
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
    if (banner) {
      const pop = 1 + Math.max(0, 0.2 - banner.t) * 2, cy = y + bh * 0.42;
      ctx.globalAlpha = Math.max(0, Math.min(1, (2.6 - banner.t) * 3));
      Draw.text('레벨 ' + banner.lv + '!', W / 2, cy, 52 * pop, '#fff27a');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (flash > 0) { ctx.fillStyle = `rgba(255,70,90,${flash})`; ctx.fillRect(0, 0, W, H); }
  }

  function hud() {
    $('hearts').textContent = '❤️'.repeat(Math.max(0, game.hearts)) + '🤍'.repeat(Logic.CFG.hearts - Math.max(0, game.hearts));
    $('money').textContent = won(shown);
    // 다음 레벨 목표까지
    const from = Logic.levelAt(game.lv).goal, to = Logic.levelAt(game.lv + 1).goal;
    $('lv').textContent = 'Lv.' + game.lv;
    $('goal').textContent = '/ ' + won(to);
    $('goalBar').style.width = Math.max(0, Math.min(1, (shown - from) / (to - from))) * 100 + '%';
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (mode !== 'paused') {
      time += dt;
      if (mode === 'play') { Logic.update(game, dt); drain(); hud(); }
      shake *= Math.pow(0.001, dt);
      flash = Math.max(0, flash - dt * 1.6);
      if (banner && (banner.t += dt) > 2.6) banner = null;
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
      updateCoins(dt);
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

  // 설명 그림은 게임에서 쓰는 그림 그대로
  function help() {
    Sound.init();
    document.querySelectorAll('#help canvas').forEach(cv => {
      const c = cv.getContext('2d'), state = cv.dataset.state;
      c.clearRect(0, 0, cv.width, cv.height);
      Draw.begin(c, 0.1);
      if (state === 'knob') Draw.knob(56, 62, 32, false);
      else Draw.cell({ col: 0, row: 0, state }, 56, 56, 112, { gas: true, progress: 0.4, gold: state === 'done', squash: 0 });
    });
    $('helpOk').textContent = mode === 'paused' ? '계속하기' : mode === 'over' ? '돌아가기' : '장사 시작!'; // 게임 중이면 하던 판으로, 끝난 뒤면 결과로 돌아간다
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
