const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');

const DT = 1 / 60;
const run = (g, sec) => { for (let t = 0; t < sec; t += DT) { if (g.quiet) g.nextCustomer = 1e9; L.update(g, DT); } };
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// 손님 없이 판만 시험할 때
function quiet() {
  const g = L.createGame(seeded(1));
  g.quiet = true;
  g.nextSpecial = 1e9;
  g.nextCustomer = 1e9;
  return g;
}

// 다음 특별 손님을 지금 kind로
const call = (g, kind) => { g.next = kind; g.nextSpecial = 0; };

/* ---------- 봇 ---------- */
// 사람처럼: interval마다 가장 급한 칸 하나를 처리
function smart(interval) {
  let wait = 0;
  return g => {
    if ((wait -= DT) > 0) return;
    wait = interval;
    if (!g.gas) return L.relight(g);
    const rank = c => c.cool > 0 ? 0
      : c.state === 'done' && c.t >= L.CFG.goldFrom ? 5 + c.t
      : c.state === 'flip' ? 4 + c.t
      : c.state === 'burnt' ? 2
      : c.state === 'empty' ? 1 : 0;
    let best = null;
    for (const c of g.cells) if (rank(c) > 0 && (!best || rank(c) > rank(best))) best = c;
    if (best) L.touch(g, best.col, best.row);
  };
}
// 무지성: 판 전체를 계속 문지른다
function scrub(interval) {
  let wait = 0, i = 0;
  return g => {
    if (!g.gas) L.relight(g);
    if ((wait -= DT) > 0) return;
    wait = interval;
    const n = g.cells.length, k = i++ % n;
    const row = Math.floor(k / g.cols), col = row % 2 ? g.cols - 1 - k % g.cols : k % g.cols;
    L.touch(g, col, row);
  };
}
function good(interval, sweep) {
  const a = smart(interval), b = scrub(sweep);
  return g => (L.party(g) ? b : a)(g);
}
function play(bot, seed, limit = 180) {
  const g = L.createGame(seeded(seed));
  g.maxQueue = 0;
  g.reached = [0];
  g.parties = { ok: 0, fail: 0 };
  while (!g.over && g.time < limit) { L.update(g, DT); bot(g); g.maxQueue = Math.max(g.maxQueue, g.queue.length); for (const e of g.events) { if (e.type === 'level') g.reached.push(g.time); if (e.tip > 0) g.parties.ok++; if (e.type === 'partygone') g.parties.fail++; } g.events.length = 0; }
  return g;
}

test('목표 금액을 넘으면 레벨이 오르고 판이 넓어진다', () => {
  const g = quiet();
  assert.deepStrictEqual([g.lv, g.cols, g.rows], [1, 3, 3]);
  for (const [i, lv] of L.CFG.levels.entries()) {
    g.money = lv.goal;
    run(g, DT);
    assert.deepStrictEqual([g.lv, g.cols, g.rows], [i + 1, lv.cols, lv.rows]);
  }
});

test('시간만 흘러서는 레벨이 오르지 않는다', () => {
  const g = quiet();
  g.time = 500;
  run(g, 1);
  assert.strictEqual(g.lv, 1);
});

test('잘하면 레벨 5를 넘겨 가지만, 갈수록 어려워져서 결국 끝난다', () => {
  for (const seed of [1, 7, 42, 99]) {
    const g = play(good(0.15, 0.05), seed, 900);
    assert.ok(g.over && g.lv >= 6 && g.parties.ok >= 4, `seed ${seed}: Lv.${g.lv} ${g.time.toFixed(0)}s`);
  }
});

test('손이 느려도 첫 단체주문은 해내고 레벨 3은 간다', () => {
  for (const seed of [1, 7, 42]) {
    const g = play(good(0.45, 0.14), seed, 900);
    assert.ok(g.lv >= 3 && g.parties.ok >= 1, `seed ${seed}: Lv.${g.lv} ${g.parties.ok}`);
  }
});

test('천천히 긁으면 대량 주문은 시간이 모자란다', () => {
  const g = quiet();
  g.money = L.CFG.levels[4].goal;
  run(g, DT);
  call(g, 'party');
  const bot = scrub(0.25);
  for (let t = 0; t < 40; t += DT) { g.grace = 1; run(g, DT); bot(g); } // 타는 건 빼고 시간만 본다
  assert.ok(g.events.some(e => e.type === 'partygone'));
});

test('방치하면 1분 안에 끝나지만 한순간에 끝나지는 않는다', () => {
  const g = play(() => {}, 3);
  assert.ok(g.over);
  assert.ok(g.time > 25 && g.time < 60, `${g.time.toFixed(0)}s`);
});

/* ---------- 규칙 ---------- */
test('붓기 → 뒤집기 → 꺼내기, 덜 익은 건 그대로', () => {
  const g = quiet();
  L.touch(g, 0, 0);
  run(g, 1);
  assert.strictEqual(L.touch(g, 0, 0), false);
  run(g, 2.2);
  assert.strictEqual(L.cellAt(g, 0, 0).state, 'flip');
  L.touch(g, 0, 0);
  run(g, 2.7);
  assert.strictEqual(L.cellAt(g, 0, 0).state, 'done');
  L.touch(g, 0, 0);
  assert.strictEqual(g.tray.length, 1);
});

test('노릇할 때 꺼내면 더 비싸다', () => {
  for (const [t, value] of [[0.2, L.CFG.price], [1.5, L.CFG.goldPrice], [3, L.CFG.price]]) {
    const g = quiet();
    Object.assign(L.cellAt(g, 0, 0), { state: 'done', t });
    L.touch(g, 0, 0);
    assert.strictEqual(g.tray[0].value, value, `t=${t}`);
  }
});

test('동시에 여러 칸이 타도 하트는 하나만 닳는다', () => {
  const g = quiet();
  g.cells.forEach(c => Object.assign(c, { state: 'flip', t: L.CFG.flipBurn - 0.001 }));
  run(g, 0.1);
  assert.strictEqual(g.hearts, 2);
  assert.ok(g.cells.every(c => c.state === 'burnt'));
});

test('빠르게 그어도 중간 칸이 빠지지 않는다', () => {
  const g = quiet();
  L.stroke(g, {}, 0.5, 0.5, 2.5, 0.5);
  assert.deepStrictEqual([0, 1, 2].map(c => L.cellAt(g, c, 0).state), ['raw', 'raw', 'raw']);
});

test('누른 채 있어도 같은 칸은 한 번만', () => {
  const g = quiet(), s = {};
  L.stroke(g, s, 0.5, 0.5, 0.5, 0.5);
  run(g, 3.2);
  L.stroke(g, s, 0.5, 0.5, 0.52, 0.5);
  assert.strictEqual(L.cellAt(g, 0, 0).state, 'flip');
});

test('긋는 중에 판이 넓어져도 기존 칸은 그대로', () => {
  const g = quiet(), s = {};
  L.stroke(g, s, 1.5, 1.5, 1.5, 1.5);
  g.money = L.CFG.levels[1].goal;
  run(g, 0.1);
  assert.strictEqual(g.cols, 4);
  assert.strictEqual(L.cellAt(g, 1, 1).state, 'raw');
  L.stroke(g, s, 1.5, 1.5, 3.5, 1.5);
  assert.strictEqual(L.cellAt(g, 3, 1).state, 'raw');
});

test('가스가 꺼지면 익기는 멈추고 손님은 계속 기다리다 지친다', () => {
  const g = L.createGame(seeded(5));
  run(g, 1);
  L.touch(g, 0, 0);
  g.nextGas = g.time;
  const before = g.queue[0].patience;
  run(g, 5);
  assert.strictEqual(L.cellAt(g, 0, 0).state, 'raw');
  assert.ok(L.cellAt(g, 0, 0).t < 0.05);
  assert.ok(g.queue[0].patience < before - 4.5);
  L.relight(g);
  run(g, 3.2);
  assert.strictEqual(L.cellAt(g, 0, 0).state, 'flip');
});

test('접시는 6개까지, 새 손님에게 먼저 나간다', () => {
  const g = quiet();
  g.cells.forEach(c => Object.assign(c, { state: 'done', t: 0 }));
  g.cells.forEach(c => L.touch(g, c.col, c.row));
  assert.strictEqual(g.tray.length, 6);
  g.quiet = false;
  g.nextCustomer = 0;
  g.events.length = 0;
  run(g, 0.1);
  assert.ok(g.tray.length < 6 && g.money > 0);
  // 접시만으로 주문이 끝나 줄에서 바로 빠져도 화면에 그릴 손님 정보는 온다
  assert.ok(g.events.find(e => e.type === 'arrive').who.want > 0);
});

test('레벨이 오르면 타기까지의 여유가 줄지만 1.5초 밑으로는 안 간다', () => {
  const burnAfter = money => {
    const g = quiet();
    g.money = money;
    run(g, DT);
    g.nextGas = 1e9;
    Object.assign(L.cellAt(g, 0, 0), { state: 'flip', t: 0 });
    let sec = 0;
    while (L.cellAt(g, 0, 0).state === 'flip') { run(g, DT); sec += DT; }
    return sec;
  };
  const last = burnAfter(L.CFG.levels[4].goal);
  assert.ok(last < burnAfter(0) * 0.75 && last > 1.5, `${last.toFixed(1)}s`);
});

test('노릇한 걸 받은 손님은 인내심이 돌아온다', () => {
  const g = quiet();
  g.queue.push({ id: 1, want: 3, got: 0, patience: 5, max: 20, look: 0 });
  Object.assign(L.cellAt(g, 0, 0), { state: 'done', t: L.CFG.goldFrom + 0.1 });
  L.touch(g, 0, 0);
  assert.strictEqual(g.queue[0].patience, 5 + L.CFG.goldCheer);
});

// 레벨 3이 되고 단체손님이 막 도착한 상태
function withParty() {
  const g = quiet();
  g.money = L.CFG.levels[L.CFG.partyLv - 1].goal;
  run(g, DT);
  call(g, 'party');
  run(g, DT);
  g.money = 0;
  return g;
}

test('단체손님은 레벨 3부터 오고, 주문은 레벨마다 끝없이 커진다', () => {
  for (let seed = 1; seed <= 40; seed++) { // 레벨 3 전의 주머니에는 단체손님이 없다
    const small = L.createGame(seeded(seed * 31));
    small.money = L.CFG.levels[1].goal;
    for (let t = 0; t < 90 && small.lv < 3; t += DT) {
      small.money = L.CFG.levels[1].goal; small.hearts = 3;
      L.update(small, DT);
      assert.strictEqual(L.party(small), null);
    }
  }
  assert.strictEqual(L.party(withParty()).want, 30);
  assert.strictEqual(L.levelAt(5).party, 100);
  for (let lv = 5; lv < 15; lv++) {
    assert.ok(L.levelAt(lv + 1).party > L.levelAt(lv).party);
    assert.ok(L.levelAt(lv + 1).goal > L.levelAt(lv).goal);
  }
});

test('단체손님 주문을 다 채우면 큰 팁', () => {
  const g = withParty(), big = L.party(g), want = big.want;
  big.got = want - 1;
  Object.assign(L.cellAt(g, 0, 0), { state: 'done', t: 0 });
  L.touch(g, 0, 0);
  assert.strictEqual(g.money, L.CFG.price + want * L.CFG.partyTip);
  assert.strictEqual(L.party(g), null);
  assert.ok(g.nextSpecial >= g.time + L.CFG.specialEvery - 0.1 && g.nextSpecial < 1e8);
});

test('단체손님을 못 채우면 하트가 닳고, 기다리던 손님의 인내심은 멈춘다', () => {
  const g = withParty();
  g.queue.push({ id: 99, want: 3, got: 0, patience: 5, max: 20, look: 0 });
  L.party(g).patience = 8;
  run(g, 7);
  assert.strictEqual(g.queue[1].patience, 5);
  run(g, 2);
  assert.strictEqual(L.party(g), null);
  assert.strictEqual(g.hearts, L.CFG.hearts - 1);
});

test('노릇한 걸 줘도 단체손님의 제한 시간은 늘지 않는다', () => {
  const g = withParty(), big = L.party(g);
  big.patience = 5;
  Object.assign(L.cellAt(g, 0, 0), { state: 'done', t: L.CFG.goldFrom + 0.1 });
  L.touch(g, 0, 0);
  assert.strictEqual(big.patience, 5);
});

test('단체손님이 있는 동안은 늦게 탄다', () => {
  const burnAfter = g => {
    Object.assign(L.cellAt(g, 0, 0), { state: 'flip', t: 0 });
    let sec = 0;
    while (L.cellAt(g, 0, 0).state === 'flip') { run(g, DT); sec += DT; }
    return sec;
  };
  const plain = withParty();
  plain.queue.shift();
  plain.nextSpecial = 1e9;
  assert.ok(burnAfter(withParty()) > burnAfter(plain) * 1.1);
});

const guest = extra => Object.assign({ id: 50, want: 3, got: 0, patience: 20, max: 20, look: 0 }, extra);
const done = (g, col, t) => { Object.assign(L.cellAt(g, col, 0), { state: 'done', t, cool: 0 }); L.touch(g, col, 0); };

test('까다로운 손님은 노릇한 것만 받고, 나머지는 뒷사람에게 간다', () => {
  const g = quiet();
  g.queue.push(guest({ id: 1, picky: true }), guest({ id: 2 }));
  done(g, 0, 0);
  assert.deepStrictEqual(g.queue.map(q => q.got), [0, 1]);
  done(g, 1, L.CFG.goldFrom + 0.1);
  assert.deepStrictEqual(g.queue.map(q => q.got), [1, 1]);
});

test('까다로운 손님만 있으면 덜 노릇한 건 접시에 남는다', () => {
  const g = quiet();
  g.queue.push(guest({ picky: true }));
  done(g, 0, 0);
  assert.strictEqual(g.tray.length, 1);
  assert.strictEqual(g.queue[0].got, 0);
});

// 레벨 2에서 먹방 손님이 막 온 상태
function withMuk() {
  const g = quiet();
  g.money = L.CFG.levels[1].goal;
  run(g, DT);
  call(g, 'muk');
  run(g, DT);
  g.money = 0;
  return g;
}
const feed = g => {
  const eater = L.muk(g);
  eater.got = eater.want - 1;
  done(g, 0, 0);
};

test('먹방 손님은 안 가고 점점 더 시키며, 팁도 커진다', () => {
  const g = withMuk(), eater = L.muk(g);
  assert.strictEqual(eater.want, L.CFG.mukStart);
  feed(g);
  assert.strictEqual(L.muk(g), eater);
  assert.strictEqual(eater.want, L.CFG.mukStart + 1);
  assert.strictEqual(g.money, L.CFG.price + L.CFG.mukTip);
  feed(g);
  assert.strictEqual(g.money, L.CFG.price * 2 + L.CFG.mukTip * 3 + L.CFG.chainBonus * (g.chain - 1));
});

test('먹방은 초반에 놓치면 하트가 닳고, 세 번 채운 뒤에는 안 닳는다', () => {
  for (const [rounds, hearts] of [[0, 2], [3, 3]]) {
    const g = withMuk();
    for (let i = 0; i < rounds; i++) { run(g, 0.5); feed(g); }
    L.muk(g).patience = 0.01;
    run(g, 0.05);
    assert.strictEqual(L.muk(g), null);
    assert.strictEqual(g.hearts, hearts, `${rounds}번`);
  }
});

test('먹방 손님과 단체손님은 같이 오지 않는다', () => {
  const g = withMuk();
  g.lv = L.CFG.partyLv;
  call(g, 'party');
  run(g, 1);
  assert.strictEqual(L.party(g), null);
});

// 레벨 3까지 오른 채로 두고 등장만 기록한다
function arrivals(seed, lv, sec) {
  const g = L.createGame(seeded(seed)), out = [];
  g.money = L.CFG.levels[lv - 1].goal;
  for (let t = 0; t < sec; t += DT) {
    g.money = L.CFG.levels[lv - 1].goal;
    g.hearts = 3;
    L.update(g, DT);
    for (const e of g.events) if (e.type === 'arrive') out.push({ t: g.time, q: e.who, kind: e.who.party ? 'party' : e.who.muk ? 'muk' : e.who.picky ? 'picky' : 'plain' });
    g.events.length = 0;
    assert.ok(!(L.party(g) && L.muk(g)));
    assert.ok(g.queue.length <= L.CFG.maxQueue + 1);
  }
  return out;
}
const seeds = Array.from({ length: 30 }, (_, i) => (i + 1) * 7919);

test('먹방과 단체 중 무엇이 먼저일지는 판마다 다르다', () => {
  // 실제처럼 레벨 1 → 2에서 20초 → 3
  const firstBig = seed => {
    const g = L.createGame(seeded(seed));
    for (let t = 0; t < 120; t += DT) {
      g.money = L.CFG.levels[t < 10 ? 0 : t < 30 ? 1 : 2].goal;
      g.hearts = 3;
      L.update(g, DT);
      const e = g.events.find(e => e.type === 'arrive' && (e.who.party || e.who.muk));
      if (e) return e.who.party ? 'party' : 'muk';
      g.events.length = 0;
    }
  };
  const kinds = seeds.map(firstBig);
  for (const kind of ['party', 'muk']) assert.ok(kinds.filter(k => k === kind).length >= 6, kinds.join());
});

test('손님이 몰려오는 때와 뜸한 때가 있다', () => {
  const gaps = [];
  for (const s of seeds.slice(0, 10)) {
    const list = arrivals(s, 1, 120);
    for (let i = 1; i < list.length; i++) gaps.push(list[i].t - list[i - 1].t);
  }
  assert.ok(gaps.some(x => x < 1.2), '몰림');
  assert.ok(gaps.some(x => x > 8), '한가함');
});

test('줄에 선 손님끼리는 생김새가 겹치지 않는다', () => {
  for (const s of seeds.slice(0, 10)) {
    const g = L.createGame(seeded(s));
    for (let t = 0; t < 60; t += DT) {
      g.hearts = 3;
      L.update(g, DT);
      assert.strictEqual(new Set(g.queue.map(q => q.look)).size, g.queue.length);
    }
  }
});
