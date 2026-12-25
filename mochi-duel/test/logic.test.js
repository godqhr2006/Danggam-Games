const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');

const run = (g, sec) => { for (let t = 0; t < sec; t += 1 / 60) L.update(g, 1 / 60); };

// 지정한 공격의 예고를 시작한 상태로 만든다
function attacking(name) {
  const g = L.createGame(() => 0.99);
  Object.assign(g.boss, { state: 'windup', attack: name, t: 0, dur: 0.5, target: g.hero.lane });
  return g;
}

test('내려찍기와 캐러멜은 옆으로 구르면 피한다', () => {
  for (const name of ['slam', 'blob']) {
    const g = attacking(name);
    L.input(g, 'left');
    run(g, 0.6);
    assert.strictEqual(g.hero.hp, 100, name);
  }
});

test('가만히 있으면 맞는다', () => {
  for (const name of ['slam', 'sweep', 'blob']) {
    const g = attacking(name);
    run(g, 0.6);
    assert.strictEqual(g.hero.hp, 100 - L.ATTACKS[name].damage, name);
  }
});

test('휘두르기는 굴러도 맞고 방패로 막는다', () => {
  const rolled = attacking('sweep');
  L.input(rolled, 'right');
  run(rolled, 0.6);
  assert.ok(rolled.hero.hp < 100);

  const guarded = attacking('sweep');
  L.setGuard(guarded, true);
  run(guarded, 0.6);
  assert.strictEqual(guarded.hero.hp, 100);
});

test('내려찍기는 방패로 막지 못한다', () => {
  const g = attacking('slam');
  L.setGuard(g, true);
  run(g, 0.6);
  assert.strictEqual(g.hero.hp, 66);
});

test('기력이 모자라면 방어가 깨지고 절반만 맞는다', () => {
  const g = attacking('sweep');
  g.boss.dur = 0.4; // 일찍 올려 둔 방패는 완벽 방어가 아니다
  g.hero.stamina = 5;
  L.setGuard(g, true);
  run(g, 0.45);
  assert.strictEqual(g.hero.hp, 85);
});

test('구르면 기력이 차고, 기력이 없어도 구를 수 있다', () => {
  const g = L.createGame();
  g.hero.stamina = 0;
  assert.strictEqual(L.input(g, 'left'), true);
  assert.strictEqual(g.hero.lane, -1);
  assert.strictEqual(g.hero.stamina, L.CFG.rollGain);
});

test('빈틈에 찌르면 더 크게 들어간다', () => {
  const normal = L.createGame();
  L.input(normal, 'thrust');
  run(normal, 0.2);
  assert.strictEqual(normal.boss.hp, 19.75);

  const open = L.createGame();
  Object.assign(open.boss, { state: 'open', t: 0, dur: 1 });
  L.input(open, 'thrust');
  run(open, 0.2);
  assert.strictEqual(open.boss.hp, 19);
});

test('절반 이하에서 화내고, 0이면 승리', () => {
  const g = L.createGame();
  g.boss.hp = 10.25;
  L.input(g, 'thrust');
  run(g, 0.2);
  assert.strictEqual(g.boss.angry, true);
  run(g, 0.3);
  g.boss.hp = 0.25;
  L.input(g, 'thrust');
  run(g, 0.2);
  assert.strictEqual(g.result, 'win');
});

test('체력이 0이 되면 패배', () => {
  const g = attacking('slam');
  g.hero.hp = 10;
  run(g, 0.6);
  assert.strictEqual(g.result, 'lose');
  assert.strictEqual(L.input(g, 'left'), false);
});

test('직전에 방패를 올리면 완벽 방어: 피해 없고 보스가 기절한다', () => {
  const g = attacking('sweep');
  run(g, 0.42);
  L.setGuard(g, true);
  run(g, 0.15);
  assert.strictEqual(g.hero.hp, 100);
  assert.strictEqual(g.boss.state, 'open');
  assert.ok(g.boss.dur > L.CFG.openTime);
});

test('방패를 연타하면 완벽 방어가 안 된다', () => {
  const g = attacking('sweep');
  L.setGuard(g, true);
  run(g, 0.3);
  L.setGuard(g, false);
  run(g, 0.1);
  L.setGuard(g, true);
  run(g, 0.15);
  assert.strictEqual(g.hero.hp, 100);
});

test('동작 끝 직전에 누른 입력은 이어서 나간다', () => {
  const g = L.createGame();
  L.input(g, 'thrust');
  run(g, 0.2);
  L.input(g, 'left');
  run(g, 0.2);
  assert.strictEqual(g.hero.lane, -1);
});

test('찌르는 도중에도 방패를 올릴 수 있다', () => {
  const g = attacking('sweep');
  g.boss.dur = 0.1;
  L.input(g, 'thrust');
  run(g, 0.03);
  L.setGuard(g, true);
  assert.strictEqual(g.hero.action, 'guard');
  run(g, 0.12);
  assert.strictEqual(g.hero.hp, 100);
  assert.strictEqual(g.boss.hp, L.CFG.bossHp); // 끊긴 찌르기는 안 맞는다
});

test('방패를 누른 채 찌르면 완벽 방어가 다시 생기지 않는다', () => {
  const g = attacking('sweep');
  g.boss.dur = 0.8;
  L.setGuard(g, true);
  run(g, 0.4);
  L.input(g, 'thrust');
  run(g, 0.45);
  assert.strictEqual(g.hero.hp, 100);
});

test('기력이 바닥나면 방패가 내려가고, 다시 눌러야 올라간다', () => {
  const g = L.createGame();
  g.boss.dur = 1e9;
  L.setGuard(g, true);
  run(g, 12);
  assert.notStrictEqual(g.hero.action, 'guard');
  Object.assign(g.boss, { state: 'windup', attack: 'sweep', t: 0, dur: 0.1 });
  run(g, 0.15);
  assert.strictEqual(g.hero.hp, 100 - L.ATTACKS.sweep.damage);
});

test('맞은 뒤 계속 누르고 있던 방패는 완벽 방어가 아니다', () => {
  const g = attacking('slam');
  L.setGuard(g, true);
  run(g, 1.0);
  g.events.length = 0;
  Object.assign(g.boss, { state: 'windup', attack: 'sweep', t: 0, dur: 0.05 });
  const before = g.hero.stamina;
  run(g, 0.07);
  assert.ok(g.hero.stamina < before - L.CFG.blockCost + 1);
});
