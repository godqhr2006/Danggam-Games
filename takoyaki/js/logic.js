// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기
  const CFG = {
    hearts: 3, grace: 1,
    cook1: 2.4,       // 생반죽 → 뒤집을 때
    flipBurn: 3.1,    // 안 뒤집으면 탐
    cook2: 2.1,       // 뒤집은 뒤 → 완성
    goldFrom: 0.8, goldTo: 2.1, doneBurn: 3.3, // 완성 뒤 노릇 구간과 타는 시점
    cellCooldown: 0.25,
    price: 500, goldPrice: 1000, chainBonus: 20, chainMax: 10, chainGap: 0.45,
    trayCap: 6,
    maxQueue: 4,
    goldCheer: 3,                                   // 노릇한 걸 받으면 인내심 회복(초)
    // 난이도는 시간이 아니라 번 돈(goal)으로 오르는 레벨이 정한다. 5 다음은 levelAt이 계속 만든다
    // speed: 익는 속도, slack: 타기까지 여유(1이 처음), spawn: 손님 간격, want: 최대 주문, perBall: 주문 1개당 인내심, party: 단체 주문 수
    levels: [
      { goal: 0,      cols: 3, rows: 3, speed: 1.1,  slack: 1,   spawn: 6.5, patience: 17, perBall: 0.8, want: 4, party: 0 },
      { goal: 15000,  cols: 4, rows: 3, speed: 1.2,  slack: 0.9, spawn: 5.5, patience: 15, perBall: 0.8, want: 5, party: 0 },
      { goal: 50000,  cols: 4, rows: 4, speed: 1.35, slack: 0.8, spawn: 4.5, patience: 13, perBall: 0.8, want: 6, party: 30 },
      { goal: 150000, cols: 5, rows: 4, speed: 1.5,  slack: 0.7, spawn: 3.5, patience: 11, perBall: 0.8, want: 7, party: 60 },
      { goal: 350000, cols: 5, rows: 4, speed: 1.6,  slack: 0.6, spawn: 2.8, patience: 10, perBall: 0.7, want: 8, party: 100 },
    ],
    // 단체손님: 가끔 와서 아주 많이 주문한다. 못 채우면 하트가 닳는다
    partyLv: 3, gasLv: 4,                            // 이 레벨부터 단체손님, 가스불 꺼짐
    gasFirst: 15, gasEvery: 18, gasSpread: 10,
    // 특별 손님(먹방·까다로운·단체)은 정해진 순서 없이 주머니에서 뽑는다
    specialFirst: 3, specialFirstSpread: 20,         // 레벨 2가 되고 첫 특별 손님까지
    specialEvery: 4, specialSpread: 8,               // 먹방·단체가 끝난 뒤 다음까지
    pickyEvery: 2, pickySpread: 4,                   // 뽑힌 까다로운 손님 뒤
    // 몰림과 한가함
    spawnJitter: 0.6,                                // 손님 간격이 흔들리는 폭 (간격 × 0.7~1.3)
    rushChance: 0.2, rushSize: 3, rushGap: 0.6, rushGapSpread: 0.4,
    rushWant: 4, rushPatience: 0.15,                 // 몰려온 손님은 적게 시키고, 뒤 순번일수록 더 기다린다
    lullCap: 5,                                      // 몰린 뒤에는 줄이 비어도 이만큼은 한가하다
    looks: 60,                                       // 손님 생김새 가짓수
    partyTip: 500,                                   // 팁 = 주문 개수 × partyTip
    // 제한 시간 = lead + 판 채우는 횟수 × (익는 시간 + handle) × margin
    partyLead: 3, partyHandle: 2, partyMargin: 1.2,
    // 먹방 손님: 안 가고 조금씩 계속 시킨다. 채울수록 팁이 커진다
    mukLv: 2,
    mukStart: 3, mukRounds: 8, mukSafe: 3,           // 첫 주문 개수, 최대 횟수, 이만큼 채운 뒤에는 놓쳐도 벌 없음
    mukBase: 4.5, mukPer: 0.55, mukTip: 1000,           // 제한 시간, 팁 = 몇 번째 × mukTip
    mukOthers: 0.4,                                  // 먹방 중 다른 손님의 인내심이 주는 속도
    // 까다로운 손님: 노릇한 것만 받는다
    pickyPatience: 1.3,
    partyEase: 0.95,                                 // 단체손님이 있는 동안 타기까지 여유(최소)
  };

  // 레벨 6부터는 타는 속도는 그대로 두고 손님이 끝없이 몰린다
  function levelAt(lv) {
    const n = CFG.levels.length;
    if (lv <= n) return CFG.levels[lv - 1];
    const last = CFG.levels[n - 1], k = lv - n;
    return Object.assign({}, last, {
      goal: last.goal + 300000 * k + 50000 * k * (k - 1) / 2,
      speed: Math.min(2, last.speed + 0.05 * k),
      spawn: Math.max(0.8, last.spawn - 0.35 * k),
      patience: Math.max(3, last.patience - 1.3 * k),
      perBall: Math.max(0.3, last.perBall - 0.07 * k),
      want: last.want + k,
      party: last.party + 20 * k,
    });
  }

  const newCell = (col, row) => ({ col, row, state: 'empty', t: 0, cool: 0 });

  function createGame(rng) {
    const g = {
      rng: rng || Math.random,
      time: 0, over: false, events: [],
      hearts: CFG.hearts, grace: 0, money: 0, served: 0,
      cols: 0, rows: 0, lv: 1, cells: [],
      queue: [], nextCustomer: 0.6, ids: 0,
      tray: [],
      gas: true, nextGas: Infinity,
      nextSpecial: Infinity, bag: [], next: null, drawn: [],
      burst: 0, lull: false,
      chain: 0, lastOut: -9,
    };
    grow(g);
    g.events.length = 0;
    return g;
  }

  function emit(g, type, data) { g.events.push(Object.assign({ type }, data)); }

  const level = g => levelAt(g.lv);

  // 목표 금액을 넘으면 레벨이 오른다. 판을 넓혀도 기존 칸 상태는 (col,row) 그대로 남는다
  function grow(g) {
    while (g.money >= levelAt(g.lv + 1).goal) {
      g.lv++;
      if (g.lv === CFG.mukLv) g.nextSpecial = g.time + CFG.specialFirst + g.rng() * CFG.specialFirstSpread;
      // 단체손님이 열리면 주머니를 새로 채우고 곧 하나를 뽑는다
      if (g.lv === CFG.partyLv) {
        g.bag = [];
        g.next = null;
        if (g.nextSpecial < Infinity) g.nextSpecial = Math.min(g.nextSpecial, g.time + 2 + g.rng() * 10);
      }
      if (g.lv === CFG.gasLv) g.nextGas = g.time + CFG.gasFirst;
      emit(g, 'level', { lv: g.lv });
    }
    const { cols, rows } = level(g);
    if (cols === g.cols && rows === g.rows) return;
    const cells = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) cells.push(cellAt(g, c, r) || newCell(c, r));
    Object.assign(g, { cols, rows, cells });
    emit(g, 'grow');
  }

  function cellAt(g, col, row) {
    if (col < 0 || row < 0 || col >= g.cols || row >= g.rows) return null;
    return g.cells[row * g.cols + col];
  }

  const speed = g => level(g).speed;
  // 단체손님은 늘 줄 맨 앞에 선다
  const party = g => g.queue.length && g.queue[0].party ? g.queue[0] : null;
  const slack = g => Math.max(party(g) ? CFG.partyEase : 0, level(g).slack);

  function hurt(g, why) {
    if (g.over || g.grace > 0) return;
    g.hearts--;
    g.grace = CFG.grace;
    emit(g, 'hurt', { why });
    if (g.hearts <= 0) { g.over = true; emit(g, 'over'); }
  }

  function set(cell, state) { cell.state = state; cell.t = 0; }

  const isGold = c => c.state === 'done' && c.t >= CFG.goldFrom && c.t < CFG.goldTo;

  // 칸에 손가락이 들어왔을 때: 상태에 맞는 동작 하나
  function touch(g, col, row) {
    const c = cellAt(g, col, row);
    if (g.over || !c || c.cool > 0) return false;
    if (c.state === 'empty') { set(c, 'raw'); emit(g, 'pour', { col, row }); }
    else if (c.state === 'flip') { set(c, 'back'); emit(g, 'flip', { col, row }); }
    else if (c.state === 'burnt') { set(c, 'empty'); emit(g, 'clean', { col, row }); }
    else if (c.state === 'done') takeOut(g, c);
    else return false;
    c.cool = CFG.cellCooldown;
    return true;
  }

  function takeOut(g, c) {
    const gold = isGold(c);
    g.chain = g.time - g.lastOut <= CFG.chainGap ? g.chain + 1 : 1;
    g.lastOut = g.time;
    const value = (gold ? CFG.goldPrice : CFG.price) + CFG.chainBonus * (Math.min(g.chain, CFG.chainMax) - 1);
    set(c, 'empty');
    const ball = { value, gold };
    emit(g, 'out', { col: c.col, row: c.row, gold, chain: g.chain });
    if (!deliver(g, ball, c)) {
      if (g.tray.length < CFG.trayCap) { g.tray.push(ball); emit(g, 'store', { col: c.col, row: c.row, gold }); }
      else emit(g, 'waste', { col: c.col, row: c.row });
    }
  }

  // 받아 주는 손님 중 맨 앞에게. 까다로운 손님은 노릇한 것만 받는다. 아무도 없으면 false
  function deliver(g, ball, from) {
    const i = g.queue.findIndex(q => !q.picky || ball.gold);
    g.queue.slice(0, i < 0 ? g.queue.length : i).forEach(q => emit(g, 'snub', { id: q.id }));
    const who = g.queue[i];
    if (!who) return false;
    who.got++;
    g.served++;
    g.money += ball.value;
    if (ball.gold && !who.party && !who.muk) who.patience = Math.min(who.max, who.patience + CFG.goldCheer);
    emit(g, 'serve', { id: who.id, value: ball.value, gold: ball.gold, col: from ? from.col : -1, row: from ? from.row : -1 });
    if (who.got < who.want) return true;
    if (who.muk) { nextRound(g, who); return true; }
    g.queue.splice(i, 1);
    const tip = who.party ? who.want * CFG.partyTip : 0;
    g.money += tip;
    if (who.party) endParty(g);
    emit(g, 'happy', { id: who.id, tip });
    return true;
  }

  // 접시에 있는 것 중 받아 줄 손님이 있는 것만 내보낸다
  function flushTray(g) {
    g.tray = g.tray.filter(ball => !deliver(g, ball));
  }

  const muk = g => g.queue.length && g.queue[0].muk ? g.queue[0] : null;
  const mukTime = (g, want) => (CFG.mukBase + want * CFG.mukPer) * Math.min(1, 1.3 / level(g).speed);

  function order(g, who, want) {
    who.want = want;
    who.got = 0;
    who.patience = who.max = mukTime(g, want);
  }

  function nextRound(g, who) {
    who.round++;
    const tip = who.round * CFG.mukTip;
    g.money += tip;
    emit(g, 'bite', { id: who.id, tip, round: who.round });
    if (who.round < CFG.mukRounds) return order(g, who, CFG.mukStart + who.round);
    g.queue.shift();
    endMuk(g);
    emit(g, 'happy', { id: who.id, tip: 0 });
  }

  const wait = (g, base, spread) => { g.nextSpecial = g.time + base + g.rng() * spread; };
  const endMuk = g => wait(g, CFG.specialEvery, CFG.specialSpread);

  // 줄에 없는 생김새를 고른다
  function newLook(g) {
    let look = Math.floor(g.rng() * CFG.looks);
    while (g.queue.some(q => q.look === look)) look = (look + 1) % CFG.looks;
    return look;
  }

  // 주머니에서 하나. 같은 손님이 세 번 잇달아 나오지는 않는다
  function drawSpecial(g) {
    if (!g.bag.length) {
      // 처음 주머니에는 먹방이 절반의 판에만 들어 있다
      g.bag = g.lv >= CFG.partyLv ? ['party', 'party', 'muk', 'picky', 'picky']
        : ['picky', g.rng() < 0.5 ? 'muk' : 'picky'];
      for (let i = g.bag.length - 1; i > 0; i--) {
        const j = Math.floor(g.rng() * (i + 1));
        [g.bag[i], g.bag[j]] = [g.bag[j], g.bag[i]];
      }
    }
    const [a, b] = g.drawn;
    const i = g.bag.findIndex(k => !(k === a && k === b));
    const kind = g.bag.splice(Math.max(0, i), 1)[0];
    g.drawn = [kind, a];
    return kind;
  }

  // 때가 되면 뽑은 손님을 들인다. 자리가 없으면 뽑은 걸 들고 기다린다
  function special(g) {
    if (party(g) || muk(g) || g.time < g.nextSpecial) return;
    if (!g.next) g.next = drawSpecial(g);
    if (g.next === 'picky') {
      if (g.queue.length >= CFG.maxQueue || g.queue.some(q => q.picky)) return;
      arrive(g, true);
      wait(g, CFG.pickyEvery, CFG.pickySpread);
    } else {
      g.burst = 0;
      g.lull = false;
      g.nextSpecial = Infinity; // 끝날 때 다시 정한다
      if (g.next === 'party') inviteParty(g);
      else inviteMuk(g);
    }
    g.next = null;
  }

  function inviteMuk(g) {
    const who = { id: ++g.ids, muk: true, round: 0, look: newLook(g) };
    order(g, who, CFG.mukStart);
    g.queue.unshift(who);
    emit(g, 'arrive', { id: who.id, who });
    flushTray(g);
  }

  // rush: 몰려온 무리에서 몇 번째인지 (0이면 혼자 온 손님)
  function arrive(g, forcePicky, rush) {
    const top = rush ? Math.min(CFG.rushWant, level(g).want) : level(g).want;
    const want = 2 + Math.floor(g.rng() * (top - 1));
    const picky = !!forcePicky; // 까다로운 손님은 주머니에서만 나온다
    const count = picky ? Math.min(want, 4) : want;
    const patience = (level(g).patience + count * level(g).perBall)
      * (picky ? CFG.pickyPatience : 1) * (1 + CFG.rushPatience * (rush || 0));
    g.queue.push({ id: ++g.ids, picky, want: count, got: 0, patience, max: patience, look: newLook(g) });
    emit(g, 'arrive', { id: g.ids, who: g.queue[g.queue.length - 1] });
    flushTray(g);
  }

  // 다음 보통 손님. 가끔 우르르 몰리고, 그 뒤에는 한동안 뜸하다
  function nextGuest(g) {
    const spawn = level(g).spawn;
    let rush = 0;
    if (!g.burst && !muk(g) && g.queue.length <= 1 && g.rng() < CFG.rushChance) g.burst = CFG.rushSize;
    if (g.burst) rush = CFG.rushSize - g.burst + 1;
    g.lull = false;
    arrive(g, false, rush);
    if (g.burst && --g.burst) g.nextCustomer = CFG.rushGap + g.rng() * CFG.rushGapSpread;
    else if (rush) {
      g.lull = true;
      g.nextCustomer = spawn * (CFG.rushSize - 1);
    } else g.nextCustomer = spawn * (1 + (g.rng() - 0.5) * CFG.spawnJitter);
  }

  // 판을 몇 번 채워야 하는지 세서 빠듯하게 준다
  function partyTime(g, want) {
    const batches = Math.ceil(Math.max(0, want - g.tray.length) / g.cells.length);
    const tight = Math.max(1, CFG.partyMargin - 0.04 * Math.max(0, g.lv - CFG.levels.length));
    return CFG.partyLead + batches * ((CFG.cook1 + CFG.cook2) / level(g).speed + CFG.partyHandle) * tight;
  }

  function inviteParty(g) {
    const want = level(g).party, patience = partyTime(g, want);
    const who = { id: ++g.ids, party: true, want, got: 0, patience, max: patience, look: newLook(g) };
    g.queue.unshift(who);
    emit(g, 'arrive', { id: who.id, who });
    flushTray(g);
  }

  function endParty(g) {
    wait(g, CFG.specialEvery, CFG.specialSpread);
    g.nextCustomer = Math.max(g.nextCustomer, 2); // 한숨 돌릴 틈
  }

  function relight(g) {
    if (g.gas || g.over) return false;
    g.gas = true;
    g.nextGas = g.time + CFG.gasEvery + g.rng() * CFG.gasSpread;
    emit(g, 'gason');
    return true;
  }

  function cook(g, c, dt) {
    // 레벨이 오를수록 빨리 익고, 뒤집기/꺼내기 여유(노릇 구간 포함)는 짧아진다
    c.t += c.state === 'raw' || c.state === 'back' ? dt * speed(g) : dt / slack(g);
    if (c.state === 'raw' && c.t >= CFG.cook1) { set(c, 'flip'); emit(g, 'ready', { col: c.col, row: c.row }); }
    else if (c.state === 'back' && c.t >= CFG.cook2) { set(c, 'done'); emit(g, 'ready', { col: c.col, row: c.row }); }
    else if ((c.state === 'flip' && c.t >= CFG.flipBurn) || (c.state === 'done' && c.t >= CFG.doneBurn)) {
      set(c, 'burnt');
      emit(g, 'burn', { col: c.col, row: c.row });
      hurt(g, 'burn');
    }
  }

  function update(g, dt) {
    if (g.over) return;
    g.time += dt;
    g.grace = Math.max(0, g.grace - dt);
    grow(g);

    if (g.gas && !party(g) && g.time >= g.nextGas) { g.gas = false; emit(g, 'gasoff'); }

    g.cells.forEach(c => {
      c.cool = Math.max(0, c.cool - dt);
      if (g.gas && c.state !== 'empty' && c.state !== 'burnt') cook(g, c, dt);
    });

    // 손님. 단체손님이 있는 동안에는 새 손님이 없고, 먼저 온 손님은 밖에서 기다려 준다
    special(g);
    const big = party(g);
    if (!big) g.nextCustomer -= dt;
    if (!g.queue.length) g.nextCustomer = Math.min(g.nextCustomer, g.lull ? CFG.lullCap : 1.5);
    if (!big && g.nextCustomer <= 0 && g.queue.length < CFG.maxQueue) nextGuest(g);
    const eater = muk(g);
    g.queue.forEach(q => {
      if (big && q !== big) return;
      q.patience -= eater && q !== eater ? dt * CFG.mukOthers : dt;
    });
    g.queue = g.queue.filter((q, index) => {
      if (q.patience > 0) return true;
      if (q.party) { endParty(g); emit(g, 'partygone', { id: q.id }); hurt(g, 'party'); return false; }
      if (q.muk) {
        endMuk(g);
        const full = q.round >= CFG.mukSafe;
        emit(g, full ? 'full' : 'angry', { id: q.id });
        if (!full) hurt(g, 'muk');
        return false;
      }
      emit(g, 'angry', { id: q.id, index });
      hurt(g, 'angry');
      return false;
    });
  }

  // 선분 (x0,y0)-(x1,y1)이 지나는 칸을 순서대로. 좌표 단위는 '칸'
  function cellsAlong(x0, y0, x1, y1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.15));
    const out = [];
    for (let i = 0; i <= n; i++) {
      const col = Math.floor(x0 + (x1 - x0) * i / n), row = Math.floor(y0 + (y1 - y0) * i / n);
      const last = out[out.length - 1];
      if (!last || last[0] !== col || last[1] !== row) out.push([col, row]);
    }
    return out;
  }

  // 한 번의 긋기. 칸에 '들어올 때'만 동작하고, 누른 채 멈춰 있으면 반복하지 않는다
  function stroke(g, s, x0, y0, x1, y1) {
    cellsAlong(x0, y0, x1, y1).forEach(([col, row]) => {
      const key = cellAt(g, col, row) ? col + ',' + row : null;
      if (key === s.at) return;
      s.at = key;
      if (key) touch(g, col, row);
    });
  }

  const Logic = { CFG, createGame, update, touch, stroke, cellsAlong, relight, cellAt, isGold, speed, party, muk, level, levelAt, partyTime };
  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
  else root.Logic = Logic;
})(typeof window !== 'undefined' ? window : this);
