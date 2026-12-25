const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');

const DT = 1 / 60;
const run = (g, sec) => { for (let t = 0; t < sec - 1e-9; t += DT) L.update(g, DT); };
const has = (g, type) => g.events.some(e => e.type === type);
function owner(state, t = 0, dur = 99) {
  const g = L.createGame(() => 0.5);
  g.owner = { state, t, dur, peak: 0.5, from: 0 };
  return g;
}

test('떼야 점수가 들어온다', () => {
  const g = owner('away');
  L.press(g); run(g, 1);
  assert.strictEqual(g.score, 0);
  L.release(g);
  assert.ok(g.score > 0);
});

test('한 번에 오래 먹는 쪽이 나눠 먹는 것보다 이득', () => {
  const a = owner('away'), b = owner('away');
  L.press(a); run(a, 3); L.release(a);
  for (let i = 0; i < 6; i++) { L.press(b); run(b, 0.5); L.release(b); }
  assert.ok(a.score > b.score * 2, `${a.score} / ${b.score}`);
});

test('볼 때 먹고 있으면 하트와 먹던 점수를 잃는다', () => {
  const g = owner('turn', 0, 0.5);
  L.press(g); run(g, 1);
  assert.strictEqual(g.hearts, 2);
  assert.strictEqual(g.score, 0);
  assert.strictEqual(g.eating, false);
});

test('보고 있을 때 누르면 바로 들키고, 혼나는 중에는 또 닳지 않는다', () => {
  const g = owner('look');
  L.press(g); L.press(g);
  assert.strictEqual(g.hearts, 2);
});

test('고개가 많이 돌아왔을 때 뗄수록 많이 번다', () => {
  const early = owner('turn', 0.2, 1), late = owner('turn', 0.9, 1);
  for (const g of [early, late]) { L.press(g); g.pot = 10; L.release(g); }
  assert.ok(early.score < 12 && !early.events.some(e => e.close));
  assert.ok(late.score > 25 && late.events.some(e => e.close));
});

test('다 돌아본 직후 아주 잠깐은 봐준다', () => {
  const g = owner('look');
  g.eating = true; g.pot = 10;
  run(g, 0.05); L.release(g);
  assert.strictEqual(g.hearts, 3);
  assert.ok(g.score > 0);
});

test('제한 시간 안에 못 비우면 하트가 줄고 새 접시가 온다', () => {
  const g = owner('away');
  g.snack = 30; g.left = 0.5;
  run(g, 0.6);
  assert.ok(has(g, 'late'));
  assert.strictEqual(g.hearts, 2);
  assert.strictEqual(g.snack, L.CFG.snack);
  assert.ok(g.left > 10);
});

test('혼나는 동안에는 접시 시간이 멈춘다', () => {
  const g = owner('scold', 0, 99);
  const left = g.left;
  run(g, 2);
  assert.strictEqual(g.left, left);
});

test('접시를 비우면 다음 접시가 나온다', () => {
  const g = owner('away');
  L.press(g); run(g, 5.1);
  assert.strictEqual(g.plates, 1);
  assert.ok(g.eating);
});

test('하트를 다 잃으면 끝나고 더 눌러도 그대로', () => {
  const g = owner('look');
  g.hearts = 1;
  L.press(g); L.press(g);
  assert.ok(g.over);
  assert.strictEqual(g.hearts, 0);
});

test('일시정지로 내려놓으면 점수도 벌도 없다', () => {
  const g = owner('away');
  L.press(g); run(g, 1); L.drop(g);
  assert.strictEqual(g.score, 0);
  assert.strictEqual(g.hearts, 3);
});

test('돌아보는 예고는 끝까지 사람이 반응할 만큼 길다', () => {
  const g = L.createGame(() => 0);
  assert.ok(L.CFG.twitch + L.CFG.snapMin >= 0.5);
  // 척하다 진짜로 돌 때는 고개가 움직이기 시작한 순간부터 센다
  assert.ok(L.CFG.feint[0] / 2 + L.CFG.whipMin + L.CFG.grace >= 0.6);
  g.lv = 999;
  L.setOwner(g, 'turn');
  assert.ok(g.owner.dur + L.CFG.grace >= 0.35);
});

test('혼나는 중에 새로 누르고 있으면 끝나고 바로 먹고, 떼면 안 먹는다', () => {
  for (const keep of [true, false]) {
    const g = owner('look');
    L.press(g); L.release(g);
    L.press(g);
    if (!keep) L.release(g);
    run(g, L.CFG.scold + 0.1);
    assert.strictEqual(g.eating, keep);
    assert.strictEqual(g.hearts, 2);
  }
});

test('들킨 손을 그대로 누르고 있으면 다시 먹지 않는다', () => {
  const g = owner('look');
  L.press(g);
  run(g, L.CFG.scold + 0.1);
  assert.strictEqual(g.eating, false);
});

test('돌아보는 척은 끝까지 버텨도 안 들키고, 고개가 되돌아간다', () => {
  const g = owner('feint', 0, 1);
  L.press(g);
  run(g, 0.5);
  assert.ok(Math.abs(L.turned(g) - 0.5) < 0.05);
  run(g, 0.6);
  assert.strictEqual(g.owner.state, 'away');
  assert.strictEqual(g.hearts, 3);
  assert.ok(g.eating);
});

test('척은 아슬아슬로 치지 않는다', () => {
  assert.ok(L.CFG.feintPeak[1] < L.CFG.closeAt);
});

test('홱: 움찔한 다음 빠르게 돌아본다', () => {
  const g = owner('twitch', 0, L.CFG.twitch);
  run(g, L.CFG.twitch + 0.05);
  assert.strictEqual(g.owner.state, 'turn');
  assert.ok(g.owner.dur <= L.CFG.snap);
  run(g, L.CFG.snap);
  assert.strictEqual(g.owner.state, 'look');
});

test('고양이가 볼 때 계속 먹으면 일러서 주인이 바로 돌아본다', () => {
  const g = owner('away');
  L.setCat(g, 'watch', 99);
  L.press(g);
  run(g, L.CFG.catAlarm + 0.05);
  assert.ok(has(g, 'meow'));
  assert.strictEqual(g.owner.state, 'turn');
  assert.strictEqual(g.cat.state, 'go');
  run(g, 0.4);
  assert.strictEqual(g.hearts, 2);
});

test('고양이 앞에서는 끊어 먹으면 안 이른다', () => {
  const g = owner('away');
  L.setCat(g, 'watch', 99);
  for (let i = 0; i < 5; i++) { L.press(g); run(g, 0.4); L.release(g); run(g, 0.6); }
  assert.ok(!has(g, 'meow'));
  assert.ok(g.cat.alarm < 0.1);
});

test('이미 보고 있으면 고양이가 일러도 그대로', () => {
  const g = owner('look');
  L.setCat(g, 'watch', 99);
  g.cat.alarm = 0.9;
  g.eating = true; run(g, 0.02);
  assert.ok(has(g, 'meow'));
  assert.strictEqual(g.owner.state, 'look');
});

test('아슬아슬을 이으면 점수가 불고 하트가 돌아온다', () => {
  const g = owner('away');
  g.hearts = 1;
  const gains = [];
  for (let i = 0; i < L.CFG.healEvery; i++) {
    g.owner = { state: 'turn', t: 0.9, dur: 1, peak: 0, from: 0 };
    L.press(g); g.pot = 100; L.release(g);
    gains.push(g.events.filter(e => e.type === 'gulp').pop().gain);
  }
  assert.ok(gains[4] > gains[0]);
  assert.strictEqual(g.hearts, 2);
  assert.strictEqual(g.bestStreak, L.CFG.healEvery);
});

test('일찍 떼면 연속이 끊기지만 짧은 한 입은 괜찮다', () => {
  const g = owner('away');
  g.streak = 3;
  L.press(g); run(g, 0.2); L.release(g);
  assert.strictEqual(g.streak, 3);
  L.press(g); run(g, 1); L.release(g);
  assert.strictEqual(g.streak, 0);
});

test('레벨은 비운 접시로 오르고, 레벨 3부터 고양이가 온다', () => {
  const g = owner('away');
  g.plates = L.levelAt(3).goal - 1; g.lv = 2; g.snack = 0.1;
  L.press(g); run(g, 0.1); L.release(g);
  assert.strictEqual(g.lv, 3);
  run(g, L.CFG.catFirst + L.CFG.catCome + 0.1);
  assert.strictEqual(g.cat.state, 'watch');
});

test('레벨은 끝없이 이어지고 점점 빡빡해진다', () => {
  for (let lv = 1; lv < 40; lv++) {
    const a = L.levelAt(lv), b = L.levelAt(lv + 1);
    assert.ok(b.goal > a.goal && b.turn <= a.turn && b.limit <= a.limit && b.away <= a.away && b.whip >= a.whip && b.snap >= a.snap);
  }
  // 그래도 한 접시를 먹는 데 걸리는 시간보다는 길다
  assert.ok(L.levelAt(99).limit > L.CFG.snack / L.CFG.bite);
});

test('척하다가 그 자리에서 진짜로 돌아보기도 한다', () => {
  const g = owner('feint', 0, 1);
  g.owner.whip = true;
  L.press(g);
  run(g, 0.55);
  assert.ok(has(g, 'whip'));
  assert.strictEqual(g.owner.state, 'turn');
  assert.ok(L.turned(g) >= 0.5 && L.turned(g) < 0.8, '고개가 튀지 않고 이어진다');
  run(g, 0.7);
  assert.strictEqual(g.hearts, 2);
});

test('하트는 회복할수록 더 길게 이어야 돌아온다', () => {
  const g = owner('away');
  g.hearts = 1;
  const at = [];
  for (let i = 1; i <= 13; i++) {
    g.owner = { state: 'turn', t: 0.9, dur: 1, peak: 0, from: 0 };
    L.press(g); L.release(g);
    if (has(g, 'heal')) at.push(i);
    g.events.length = 0;
  }
  assert.deepStrictEqual(at, [5, 13]);
});
