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
    spawnStart: 8, spawnMin: 1, spawnRamp: 18,   // 손님 간격 = max(min, start - time/ramp)
    patienceStart: 21, patienceMin: 5, patienceRamp: 9,
    goldCheer: 3,                                   // 노릇한 걸 받으면 인내심 회복(초)
    windowRamp: 150, windowMin: 0.15,               // 타기까지 여유 = max(min, 1 - time/ramp)
    speedRamp: 150, speedMax: 2,                    // 익는 속도 = min(max, 1 + time/ramp)
    gasFrom: 60, gasEvery: 18, gasSpread: 10,
    boards: [{ t: 0, cols: 3, rows: 3 }, { t: 25, cols: 4, rows: 3 }, { t: 50, cols: 4, rows: 4 }, { t: 80, cols: 5, rows: 4 }],
  };

  const newCell = (col, row) => ({ col, row, state: 'empty', t: 0, cool: 0 });

  function createGame(rng) {
    const g = {
      rng: rng || Math.random,
      time: 0, over: false, events: [],
      hearts: CFG.hearts, grace: 0, money: 0, served: 0,
      cols: 0, rows: 0, level: -1, cells: [],
      queue: [], nextCustomer: 0.6, ids: 0,
      tray: [],
      gas: true, nextGas: CFG.gasFrom,
      chain: 0, lastOut: -9,
    };
    grow(g);
    g.events.length = 0;
    return g;
  }

  function emit(g, type, data) { g.events.push(Object.assign({ type }, data)); }

  // 판을 넓혀도 기존 칸 상태는 (col,row) 그대로 남는다
  function grow(g) {
    let level = 0;
    CFG.boards.forEach((b, i) => { if (g.time >= b.t) level = i; });
    if (level === g.level) return;
    const { cols, rows } = CFG.boards[level];
    const cells = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) cells.push(cellAt(g, c, r) || newCell(c, r));
    Object.assign(g, { cols, rows, cells, level });
    emit(g, 'grow');
  }

  function cellAt(g, col, row) {
    if (col < 0 || row < 0 || col >= g.cols || row >= g.rows) return null;
    return g.cells[row * g.cols + col];
  }

  const speed = g => Math.min(CFG.speedMax, 1 + g.time / CFG.speedRamp);
  const slack = g => Math.max(CFG.windowMin, 1 - g.time / CFG.windowRamp);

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

  // 맨 앞 손님에게. 손님이 없으면 false
  function deliver(g, ball, from) {
    const who = g.queue[0];
    if (!who) return false;
    who.got++;
    if (ball.gold) who.patience = Math.min(who.max, who.patience + CFG.goldCheer);
    g.served++;
    g.money += ball.value;
    emit(g, 'serve', { id: who.id, value: ball.value, gold: ball.gold, col: from ? from.col : -1, row: from ? from.row : -1 });
    if (who.got >= who.want) { g.queue.shift(); emit(g, 'happy', { id: who.id }); }
    return true;
  }

  function arrive(g) {
    const top = Math.min(8, 4 + Math.floor(g.time / 25));
    const want = 2 + Math.floor(g.rng() * (top - 1));
    const patience = Math.max(CFG.patienceMin, CFG.patienceStart - g.time / CFG.patienceRamp) + want * 0.8;
    g.queue.push({ id: ++g.ids, want, got: 0, patience, max: patience, look: Math.floor(g.rng() * 4) });
    emit(g, 'arrive', { id: g.ids, who: g.queue[g.queue.length - 1] });
    while (g.tray.length && g.queue.length) deliver(g, g.tray.shift());
  }

  function relight(g) {
    if (g.gas || g.over) return false;
    g.gas = true;
    g.nextGas = g.time + CFG.gasEvery + g.rng() * CFG.gasSpread;
    emit(g, 'gason');
    return true;
  }

  function cook(g, c, dt) {
    // 익는 시간은 빨라지고, 뒤집기/꺼내기 여유(노릇 구간 포함)는 점점 짧아진다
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

    if (g.gas && g.time >= g.nextGas) { g.gas = false; emit(g, 'gasoff'); }

    g.cells.forEach(c => {
      c.cool = Math.max(0, c.cool - dt);
      if (g.gas && c.state !== 'empty' && c.state !== 'burnt') cook(g, c, dt);
    });

    // 손님
    g.nextCustomer -= dt;
    if (!g.queue.length) g.nextCustomer = Math.min(g.nextCustomer, 1.5);
    if (g.nextCustomer <= 0 && g.queue.length < CFG.maxQueue) {
      arrive(g);
      g.nextCustomer = Math.max(CFG.spawnMin, CFG.spawnStart - g.time / CFG.spawnRamp);
    }
    g.queue.forEach(q => q.patience -= dt);
    g.queue = g.queue.filter((q, index) => {
      if (q.patience > 0) return true;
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

  const Logic = { CFG, createGame, update, touch, stroke, cellsAlong, relight, cellAt, isGold, speed };
  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
  else root.Logic = Logic;
})(typeof window !== 'undefined' ? window : this);
