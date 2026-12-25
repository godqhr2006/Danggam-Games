// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기
  const CFG = {
    hearts: 3,
    bite: 20,                        // 1초에 먹는 양 = 배율 붙기 전 점수
    snack: 100, snackBonus: 50,      // 간식 한 접시의 양, 다 비운 보너스
    multUp: 0.8, multMax: 5,         // 안 떼고 먹는 1초마다 오르는 배율
    closeAt: 0.8, closeBonus: 3,     // 고개가 이만큼 돌아온 뒤 떼면 아슬아슬, 버틸수록 이 배수까지 커진다
    streakStep: 0.1, streakMax: 10,  // 아슬아슬을 이어 갈 때마다 붙는 점수
    healEvery: 5, healMore: 3,       // 아슬아슬을 이만큼 이으면 하트 회복, 회복할 때마다 더 많이 이어야 한다
    fullHold: 0.5,                   // 이보다 짧게 먹고 떼면 연속이 끊기지 않는다
    grace: 0.1,                      // 다 돌아본 뒤에도 이만큼은 봐준다
    away: [1.4, 4.5], look: [0.8, 1.4], scold: 1.4,
    turn: [0.75, 1.3],               // 고개를 돌리는 시간 (레벨의 turn을 곱한다)
    feint: [0.9, 1.3], feintPeak: [0.35, 0.65], // 돌아보는 척: 이만큼만 돌렸다가 되돌아간다
    twitch: 0.32, snap: 0.32, snapMin: 0.18,     // 홱: 움찔한 뒤 빠르게 돌아본다
    whipTime: 0.29, whipMin: 0.14,   // 척하다 진짜로 돌아보는 데 걸리는 시간
    // 고양이: 지켜보는 동안 먹으면 경계심이 차고, 다 차면 주인에게 이른다
    catCome: 0.9, catWatch: [2.6, 4.2], catGo: 0.5, catAlarm: 0.9, catCalm: 0.7, catFirst: 2,
    catSnitch: 0.12,                 // 고양이가 이르면 이 시간 만에 돌아본다. 알아채고 떼기엔 늦다
    // 레벨은 비운 접시 수(goal)로 오른다. 5 다음은 levelAt이 계속 만든다
    // turn·away: 돌아보는 시간과 등 돌린 시간의 배수, feint·snap: 척과 홱의 확률, whip: 척하다 진짜로 돌아볼 확률
    // cat: 고양이 간격(0은 안 옴), limit: 한 접시 제한 시간
    levels: [
      { goal: 0,  turn: 1,    away: 1,    feint: 0,    whip: 0,    snap: 0,    cat: 0, limit: 15 },
      { goal: 2,  turn: 0.85, away: 0.92, feint: 0.3,  whip: 0,    snap: 0,    cat: 0, limit: 14 },
      { goal: 4,  turn: 0.74, away: 0.84, feint: 0.32, whip: 0.3,  snap: 0,    cat: 8, limit: 13.5 },
      { goal: 7,  turn: 0.66, away: 0.76, feint: 0.34, whip: 0.4,  snap: 0.2,  cat: 7, limit: 13 },
      { goal: 10, turn: 0.58, away: 0.7,  feint: 0.36, whip: 0.5,  snap: 0.25, cat: 6, limit: 12.5 },
    ],
  };

  function levelAt(lv) {
    const n = CFG.levels.length;
    if (lv <= n) return CFG.levels[lv - 1];
    const last = CFG.levels[n - 1], k = lv - n;
    return {
      goal: last.goal + 4 * k,
      turn: Math.max(0.34, last.turn - 0.05 * k),
      away: Math.max(0.45, last.away - 0.03 * k),
      feint: last.feint,
      whip: Math.min(0.7, last.whip + 0.03 * k),
      snap: Math.min(0.45, last.snap + 0.02 * k),
      cat: Math.max(4, last.cat - 0.5 * k),
      limit: Math.max(11, last.limit - 0.15 * k),
    };
  }

  function createGame(rng) {
    const g = {
      rng: rng || Math.random, time: 0, over: false, events: [],
      hearts: CFG.hearts, score: 0, plates: 0, lv: 1,
      snack: CFG.snack, left: 0, limit: 0,           // 접시에 남은 양, 남은 시간, 제한 시간
      eating: false, want: false, hold: 0, pot: 0,
      streak: 0, bestStreak: 0, healAt: CFG.healEvery, heals: 0,
      owner: { state: 'away', t: 0, dur: 0, peak: 0, from: 0 },
      cat: { state: 'off', t: 0, dur: Infinity, alarm: 0 },
    };
    serve(g);
    setOwner(g, 'away');
    return g;
  }

  function emit(g, type, data) { g.events.push(Object.assign({ type }, data)); }

  const level = g => levelAt(g.lv);
  const between = (g, [a, b]) => a + (b - a) * g.rng();

  function setOwner(g, state, dur) {
    const o = g.owner = { state, t: 0, dur: 0, peak: 0, from: 0 };
    if (dur) o.dur = dur;
    else if (state === 'scold') o.dur = CFG.scold;
    else if (state === 'twitch') o.dur = CFG.twitch;
    else o.dur = between(g, CFG[state]) * (state === 'turn' ? level(g).turn : state === 'away' ? level(g).away : 1);
    if (state === 'feint') {
      o.peak = between(g, CFG.feintPeak);
      o.whip = g.rng() < level(g).whip;
    }
    emit(g, state);
  }

  // 등을 돌리고 있다가 다음에 할 행동
  function stir(g) {
    const L = level(g), r = g.rng();
    setOwner(g, r < L.snap ? 'twitch' : r < L.snap + L.feint ? 'feint' : 'turn');
  }

  function setCat(g, state, dur) {
    g.cat = { state, t: 0, dur, alarm: state === 'watch' ? 0 : g.cat.alarm };
    if (state === 'come' || state === 'watch') emit(g, 'cat' + state);
  }

  function serve(g) {
    g.snack = CFG.snack;
    g.left = g.limit = level(g).limit;
  }

  const mult = g => Math.min(CFG.multMax, 1 + g.hold * CFG.multUp);

  // 고개가 돌아온 정도 0~1. 화면은 이 값을 그대로 보여 준다
  function turned(g) {
    const o = g.owner, k = Math.min(1, o.t / o.dur);
    if (o.state === 'turn') return o.from + (1 - o.from) * k;
    if (o.state === 'feint') return Math.sin(k * Math.PI) * o.peak;
    return o.state === 'look' || o.state === 'scold' ? 1 : 0;
  }

  function breakStreak(g) {
    g.streak = 0;
    g.healAt = CFG.healEvery + CFG.healMore * g.heals;
  }

  function hurt(g) {
    g.hearts--;
    breakStreak(g);
    if (g.hearts <= 0) { g.over = true; g.eating = g.want = false; emit(g, 'over'); }
  }

  function caught(g) {
    emit(g, 'caught', { lost: Math.round(g.pot * mult(g)) });
    g.eating = false; g.hold = g.pot = 0;
    setOwner(g, 'scold');
    hurt(g);
  }

  function press(g) {
    if (g.over || g.eating) return;
    // 혼나는 중에 미리 누르고 있으면 끝나자마자 먹는다
    if (g.owner.state === 'scold') { g.want = true; return; }
    g.eating = true; g.hold = g.pot = 0;
    emit(g, 'bite');
    if (g.owner.state === 'look') caught(g);
  }

  function release(g) {
    g.want = false;
    if (g.over || !g.eating) return;
    const close = turned(g) >= CFG.closeAt;
    const nerve = 1 + (CFG.closeBonus - 1) * turned(g) ** 2;
    if (close) { g.streak++; g.bestStreak = Math.max(g.bestStreak, g.streak); }
    else if (g.hold > CFG.fullHold) breakStreak(g);
    const combo = close ? 1 + Math.min(CFG.streakMax, g.streak - 1) * CFG.streakStep : 1;
    const gain = Math.round(g.pot * mult(g) * nerve * combo);
    g.score += gain;
    emit(g, 'gulp', { gain, close, streak: g.streak });
    if (close && g.streak >= g.healAt && g.hearts < CFG.hearts) {
      g.hearts++; g.heals++;
      g.healAt = g.streak + CFG.healEvery + CFG.healMore * g.heals;
      emit(g, 'heal');
    }
    g.eating = false; g.hold = g.pot = 0;
  }

  // 일시정지용: 먹던 것은 점수도 벌도 없이 내려놓는다
  function drop(g) { g.eating = g.want = false; g.hold = g.pot = 0; }

  function eat(g, dt) {
    g.hold += dt;
    g.pot += CFG.bite * dt;
    g.snack -= CFG.bite * dt;
    if (g.snack > 0) return;
    g.plates++;
    g.pot += CFG.snackBonus;
    emit(g, 'plate');
    while (g.plates >= levelAt(g.lv + 1).goal) {
      g.lv++;
      emit(g, 'level', { lv: g.lv });
      if (level(g).cat && g.cat.dur === Infinity) g.cat = { state: 'off', t: 0, dur: CFG.catFirst, alarm: 0 };
    }
    serve(g);
  }

  function updateCat(g, dt) {
    const c = g.cat;
    c.t += dt;
    if (c.state === 'watch') {
      c.alarm = Math.max(0, c.alarm + (g.eating ? dt : -dt * CFG.catCalm));
      if (c.alarm >= CFG.catAlarm) {
        emit(g, 'meow');
        setCat(g, 'go', CFG.catGo);
        if (g.owner.state !== 'look') setOwner(g, 'turn', CFG.catSnitch);
        return;
      }
    }
    if (c.t < c.dur) return;
    if (c.state === 'off') setCat(g, 'come', CFG.catCome);
    else if (c.state === 'come') setCat(g, 'watch', between(g, CFG.catWatch));
    else if (c.state === 'watch') setCat(g, 'go', CFG.catGo);
    else setCat(g, 'off', level(g).cat * (0.8 + 0.4 * g.rng()));
  }

  function update(g, dt) {
    if (g.over) return;
    g.time += dt;
    const o = g.owner;
    o.t += dt;
    if (g.eating) {
      if (o.state === 'look' && o.t > CFG.grace) return caught(g);
      eat(g, dt);
    }
    // 혼나는 동안에는 접시 시간이 멈춘다
    if (o.state !== 'scold') {
      g.left -= dt;
      if (g.left <= 0) {
        emit(g, 'late');
        serve(g);
        hurt(g);
        if (g.over) return;
      }
      updateCat(g, dt);
    }
    // 척하던 고개가 그 자리에서 진짜로 홱 돈다
    if (g.owner === o && o.state === 'feint' && o.whip && o.t >= o.dur / 2) {
      const from = turned(g);
      setOwner(g, 'turn', Math.max(CFG.whipMin, CFG.whipTime * Math.min(1, level(g).turn + 0.25)));
      g.owner.from = from;
      emit(g, 'whip');
      return;
    }
    if (g.owner !== o || o.t < o.dur) return; // 고양이가 일러서 이미 바뀌었을 수 있다
    if (o.state === 'away') stir(g);
    else if (o.state === 'twitch') setOwner(g, 'turn', Math.max(CFG.snapMin, CFG.snap * Math.min(1, level(g).turn + 0.15)));
    else setOwner(g, o.state === 'turn' ? 'look' : 'away');
    if (g.want && g.owner.state === 'away') { g.want = false; press(g); }
  }

  const api = { CFG, levelAt, createGame, press, release, drop, update, mult, turned, setOwner, setCat };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
