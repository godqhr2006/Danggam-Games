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
  g.nextCustomer = 1e9;
  return g;
}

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
function play(bot, seed, limit = 180) {
  const g = L.createGame(seeded(seed));
  g.maxQueue = 0;
  while (!g.over && g.time < limit) { L.update(g, DT); bot(g); g.maxQueue = Math.max(g.maxQueue, g.queue.length); g.events.length = 0; }
  return g;
}

test('부지런하면 2분은 넘기지만 영원하지는 않고, 손님 줄도 꽉 찬다', () => {
  for (const seed of [1, 7, 42, 99]) {
    const g = play(smart(0.15), seed, 600);
    assert.ok(g.time >= 120 && g.time < 300, `seed ${seed}: ${g.time.toFixed(0)}s`);
    assert.strictEqual(g.maxQueue, L.CFG.maxQueue);
  }
});

test('손이 느려도 1분 넘게 한다', () => {
  for (const seed of [1, 7, 42]) assert.ok(play(smart(0.4), seed, 600).time >= 60);
});

test('문지르기만 하면 먼저 죽고 덜 번다', () => {
  for (const seed of [1, 7, 42]) {
    const a = play(smart(0.15), seed, 600), b = play(scrub(0.05), seed, 600);
    assert.ok(b.time > 60 && b.time < 130, `seed ${seed}: scrub ${b.time.toFixed(0)}s`);
    assert.ok(b.time < a.time && b.money < a.money * 0.6, `seed ${seed}: scrub ${b.money} vs smart ${a.money}`);
  }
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
  g.time = 26;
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

test('시간이 지나면 타기까지의 여유가 줄어든다', () => {
  const burnAfter = time => {
    const g = quiet();
    g.time = time; g.nextGas = 1e9;
    Object.assign(L.cellAt(g, 0, 0), { state: 'flip', t: 0 });
    let sec = 0;
    while (L.cellAt(g, 0, 0).state === 'flip') { run(g, DT); sec += DT; }
    return sec;
  };
  assert.ok(burnAfter(100) < burnAfter(0) * 0.5);
});

test('노릇한 걸 받은 손님은 인내심이 돌아온다', () => {
  const g = quiet();
  g.queue.push({ id: 1, want: 3, got: 0, patience: 5, max: 20, look: 0 });
  Object.assign(L.cellAt(g, 0, 0), { state: 'done', t: L.CFG.goldFrom + 0.1 });
  L.touch(g, 0, 0);
  assert.strictEqual(g.queue[0].patience, 5 + L.CFG.goldCheer);
});
