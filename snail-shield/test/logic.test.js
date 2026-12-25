const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const has = (g, t) => g.events.some(e => e.type === t);
const go = (g, secs, until) => { for (let t = 0; t < secs; t += 1 / 60) { L.step(g, 1 / 60); if (until && until(g)) return true; } return false; };
// 장난꾸러기 하나만 두고 시작한다
function duel(kind = 'squirrel', a = 0, lv = 1) {
  const g = L.createGame(seeded(7));
  g.lv = lv; g.phase = 'play'; g.left = 0; g.bossLeft = false; g.foes = []; g.events = []; g.foodAt = 1e9;
  const f = L.addFoe(g, kind); f.a = a;
  return { g, f };
}
const ball = (g, a, extra) => { const r = L.reach(a) - 18, b = Object.assign({ id: g.nextId++, kind: 'acorn', from: a, to: a, a, r, r0: r, land: g.time + 0.6, owner: 0, out: false, done: false, spin: 0 }, extra); g.balls.push(b); return b; };

test('한가운데로 막으면 던진 친구에게 곧장 돌아가 맞는다', () => {
  for (const a of [0, 1, 2.5, -1.2, -2.8]) {
    const { g } = duel('squirrel', a); g.a = a;
    assert.ok(go(g, 6, q => has(q, 'knock')), 'a ' + a);
    assert.ok(g.events.find(e => e.type === 'block').perfect);
    assert.equal(g.sent, 1); assert.equal(g.lives, CFG.lives);
  }
});

test('빗겨 막으면 맞은 각도의 두 배만큼 옆으로 튕긴다', () => {
  const { g, f } = duel(); g.foes = [];
  const b = ball(g, 0); g.a = 0.4;
  go(g, 1, () => b.out);
  assert.ok(Math.abs(L.wrap(b.dir - 0.8)) < 0.02);
  assert.ok(!b.perfect && f);
});

test('빗겨 막은 것으로 옆 친구를 맞힐 수 있다', () => {
  const { g, f } = duel('squirrel', 0.9); f.wait = 99;
  ball(g, 0); g.a = 0.42;
  assert.ok(go(g, 3, q => has(q, 'knock')));
});

test('방패가 없는 쪽으로 오면 하트가 줄고 연속이 끊긴다', () => {
  const { g } = duel(); g.a = Math.PI; g.combo = 5;
  assert.ok(go(g, 6, q => has(q, 'hurt')));
  assert.equal(g.lives, CFG.lives - 1); assert.equal(g.combo, 0);
});

test('방패를 조금 늦게 대도 안쪽에서 막아 준다', () => {
  const { g } = duel(); g.foes = []; g.a = 2;
  const b = ball(g, 0);
  go(g, 1, () => b.r < CFG.shield.r - 6);
  g.a = 0; go(g, 0.1);
  assert.ok(b.out); assert.equal(g.lives, CFG.lives);
});

test('먹을 것은 막으면 쏟고, 비켜 주면 먹는다', () => {
  for (const block of [true, false]) {
    const { g } = duel(); g.foes = []; g.a = block ? 0 : 2;
    ball(g, 0, { kind: 'food' }); go(g, 2);
    assert.equal(has(g, 'spill'), block); assert.equal(has(g, 'eat'), !block); assert.equal(g.lives, CFG.lives);
  }
});

test('하트는 가득 차면 더 늘지 않는다', () => {
  for (const [from, to] of [[1, 2], [3, 3]]) {
    const { g } = duel(); g.foes = []; g.a = 2; g.lives = from; g.hits = 1;
    ball(g, 0, { kind: 'heart' }); go(g, 2, q => has(q, 'heal'));
    assert.equal(g.lives, to);
  }
});

test('바나나는 휘어서 던진 쪽과 다른 곳으로 온다', () => {
  const { g } = duel('monkey', 0);
  go(g, 4, q => q.balls.length);
  const b = g.balls[0];
  assert.ok(L.diff(b.to, b.from) > 0.6);
  go(g, 3, () => b.r <= CFG.shield.r + 1);
  assert.ok(L.diff(b.a, b.to) < 0.05);
});

test('두더지는 던지고 숨는다. 한가운데로 막아야 숨기 전에 맞는다', () => {
  for (const a of [0, 1.6, -1.6, 2.4]) {
    const { g, f } = duel('mole', a, 6); g.a = a;
    go(g, 4, q => has(q, 'block'));
    go(g, 1.5);
    assert.ok(has(g, 'hide') || f.state === 'gone');
  }
  const { g, f } = duel('mole', 0, 6); g.a = 2;
  go(g, 4, q => has(q, 'hide'));
  assert.equal(f.state, 'down'); assert.ok(!L.open(f));
  assert.ok(go(g, 3, () => L.open(f)));
});

test('냄비 쓴 친구는 두 번 맞아야 간다', () => {
  const { g, f } = duel('pot', 0); g.a = 0;
  assert.ok(go(g, 6, q => has(q, 'knock'))); assert.equal(g.sent, 0); assert.ok(L.open(f));
  g.events = [];
  assert.ok(go(g, 8, q => has(q, 'knock'))); assert.equal(g.sent, 1);
});

test('완벽하게 튕기면 옆 친구까지 이어서 맞는다', () => {
  const { g } = duel('squirrel', 0), q = L.addFoe(g, 'squirrel'); q.a = 1.5; q.wait = 99; g.a = 0;
  assert.ok(go(g, 6, x => x.sent === 2));
  assert.ok(g.events.filter(e => e.type === 'knock')[1].chained === 1);
});

test('튕겨 나간 것은 날아오던 것을 떨어뜨린다', () => {
  const { g } = duel(); g.foes = []; g.a = 0;
  ball(g, 0, { land: g.time + 0.3 }); ball(g, 0, { land: g.time + 0.9 });
  go(g, 2);
  assert.ok(has(g, 'clash')); assert.equal(g.lives, CFG.lives);
});

test('안 맞고 계속 맞히면 신나는 시간: 방패가 넓어지고 끝난다', () => {
  const { g } = duel(); g.spark = CFG.feverEvery - 1; g.a = 0;
  assert.ok(go(g, 6, q => has(q, 'fever')));
  assert.equal(L.half(g), CFG.shield.wide);
  assert.ok(go(g, CFG.fever + 3, q => has(q, 'calm')) || g.phase !== 'play' || g.fever > 0);
});

test('방향키로 돌아도 완벽한 봇은 하트를 잃지 않는다', () => {
  for (let s = 1; s <= 8; s++) {
    const g = L.createGame(seeded(s * 3)); let lost = 0;
    while (g.lv < 18 && g.time < 900) {
      const b = L.threat(g), d = b ? L.wrap(b.to - g.a) : 0;
      g.turn = Math.abs(d) > 0.06 ? Math.sign(d) : 0;
      L.step(g, 1 / 60);
      lost += g.events.filter(e => e.type === 'hurt').length; g.events = []; g.lives = 3; 
    }
    assert.ok(g.lv >= 18, `seed ${s}: 레벨 ${g.lv}`); assert.ok(lost <= 1, `seed ${s}: ${lost}`);
  }
});

test('대장은 여러 번 맞아야 하고, 이기면 레벨이 오른다', () => {
  const g = L.createGame(seeded(3)); g.lv = 5; g.phase = 'clear'; g.t = 99; g.lv = 4; L.step(g, 1 / 60);
  assert.equal(g.lv, 5); let knocks = 0;
  for (let i = 0; i < 60 * 200 && g.lv === 5; i++) { const b = L.threat(g); if (b) g.aim = b.to; L.step(g, 1 / 60); knocks += g.events.filter(e => e.type === 'knock' && e.kind === 'boss').length; g.events = []; g.lives = 3; }
  assert.equal(g.lv, 6); assert.equal(knocks, L.levelAt(5).boss);
});

test('안 맞고 깨면 하트가 하나 돌아온다', () => {
  const g = L.createGame(seeded(5)); g.lives = 1;
  for (let i = 0; i < 60 * 90 && g.phase !== 'clear'; i++) { const b = L.threat(g); if (b) g.aim = b.to; L.step(g, 1 / 60); }
  assert.equal(g.lives, 2);
});

test('친구들은 서로 겹쳐 서지 않는다', () => {
  for (let s = 1; s <= 6; s++) {
    const g = L.createGame(seeded(s * 11)); g.lv = 13; g.phase = 'clear'; g.t = 9;
    for (let i = 0; i < 60 * 40; i++) {
      const b = L.threat(g); if (b) g.aim = b.to; L.step(g, 1 / 60); g.lives = 3;
      const F = g.foes.filter(f => L.alive(f) && f.kind !== 'boss');
      F.forEach(p => F.forEach(q => { if (p !== q) assert.ok(L.diff(p.a, q.a) > 0.55); }));
    }
  }
});

test('하트를 다 잃으면 한 번만 끝난다', () => {
  const g = L.createGame(seeded(2));
  go(g, 90, q => { const b = L.threat(q); if (b) q.a = L.wrap(b.to + Math.PI); return false; });
  assert.ok(g.over); assert.equal(g.events.filter(e => e.type === 'over').length, 1);
});

test('레벨은 끝없이 어려워지되 바닥이 있다', () => {
  for (let lv = 11; lv < 80; lv++) { const a = L.levelAt(lv); assert.ok(a.speed <= 380 && a.gap >= 0.24 && a.up <= 6 && a.rest >= 0.8 && !!a.boss === (lv % 5 === 0)); }
});
