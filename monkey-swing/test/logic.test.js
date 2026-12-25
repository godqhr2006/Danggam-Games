const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const go = (g, secs, until) => { for (let t = 0; t < secs; t += 1 / 60) { L.step(g, 1 / 60); if (until && until(g)) return true; } return false; };
const types = g => g.events.map(e => e.type);
const baby = (g, i = 0) => ({ x: g.m.x, y: g.m.y + 30 + i * 23, px: g.m.x, py: g.m.y + 30 + i * 23, look: 0 });
const giveBabies = (g, n) => { g.tail = Array.from({ length: n }, (_, i) => baby(g, i)); };
// 방해물과 먹을 것을 치운다
const clear = g => { for (const k of ['items', 'bees', 'crocs', 'hippos']) g[k] = []; };
const hop = g => { assert.ok(go(g, 12, L.willGrab)); L.release(g); assert.ok(go(g, 3, q => q.phase !== 'fly')); };

test('덩굴은 늘 비슷한 높이까지 흔들린다', () => {
  const g = L.createGame(seeded(3));
  let top = 0;
  go(g, 20, q => { top = Math.max(top, Math.abs(q.a)); });
  assert.ok(top < CFG.amp + 0.12);
  g.a = 0.1; g.w = 0; top = 0;
  go(g, 8); go(g, 4, q => { top = Math.max(top, Math.abs(q.a)); });
  assert.ok(top > CFG.amp - 0.2, '작게 잡아도 다시 커진다: ' + top);
});

test('프레임 간격이 달라도 결과가 같다', () => {
  const run = dt => { const g = L.createGame(seeded(3)); for (let i = 0; i < Math.round(3 / dt); i++) L.step(g, dt); return g; };
  const a = run(1 / 120), b = run(1 / 30);
  near(a.m.x, b.m.x, 6); near(a.m.y, b.m.y, 6);
});

test('놓으면 흔들리던 방향으로 날아가고 다음 덩굴을 저절로 잡는다', () => {
  const g = L.createGame(seeded(3)), first = g.vine;
  assert.ok(go(g, 6, L.willGrab));
  assert.ok(L.release(g));
  assert.equal(g.phase, 'fly');
  assert.ok(g.m.vx > 0);
  assert.equal(L.release(g), false, '공중에서는 놓을 게 없다');
  assert.ok(go(g, 3, q => q.phase === 'swing'));
  assert.ok(g.vine.x > first.x);
  assert.equal(g.grabbed, 1);
  assert.ok(g.score >= CFG.points.grab);
});

test('공중제비 각도에서 놓으면 연속이 오르고, 아니면 끊긴다', () => {
  const g = L.createGame(seeded(3));
  go(g, 6, q => q.w > 0 && q.a > CFG.perfect[0] + 0.02);
  L.release(g);
  assert.equal(g.combo, 1); assert.equal(g.perfect, true);
  const h = L.createGame(seeded(3));
  h.combo = 4;
  go(h, 6, q => q.w > 0 && q.a > 0.2);
  L.release(h);
  assert.equal(h.combo, 0);
});

test('같은 덩굴을 되풀이해 잡아도 점수가 오르지 않는다', () => {
  const g = L.createGame(seeded(3));
  hop(g); clear(g);
  const { score, vine } = g;
  g.phase = 'fly'; g.left = null; g.m.vx = g.m.vy = 0; g.m.x = L.anchorX(vine, g.time); g.m.y = vine.y + vine.len;
  L.step(g, 1 / 60);
  assert.equal(g.phase, 'swing');
  assert.equal(g.score, score);
});

test('아기를 만나면 꼬리에 매달리고 줄은 늘어지지 않는다', () => {
  const g = L.createGame(seeded(3));
  clear(g);
  for (let i = 0; i < 6; i++) { g.items.push({ kind: 'baby', x: g.m.x, y: g.m.y, look: 0 }); go(g, 0.1); }
  assert.equal(g.tail.length, 6);
  for (let i = 0; i < 600; i++) {
    L.step(g, 1 / 60);
    if (g.phase === 'swing' && L.willGrab(g)) L.release(g);
    g.tail.forEach((b, k) => { const p = k ? g.tail[k - 1] : g.m, d = Math.hypot(b.x - p.x, b.y - p.y); assert.ok(d < (k ? CFG.tail.gap : CFG.tail.from) * 1.5 + 8 && Number.isFinite(d), `${k}번째 ${d}`); });
    clear(g);
  }
});

test('긴 줄이 바나나도 대신 먹어 준다', () => {
  const g = L.createGame(seeded(3));
  clear(g); giveBabies(g, 5); go(g, 0.2); clear(g);
  const last = g.tail[4];
  g.items.push({ kind: 'banana', x: last.x, y: last.y });
  L.step(g, 1 / 60);
  assert.ok(types(g).includes('banana'));
  assert.equal(g.items.filter(o => o.kind === 'banana' && o.x === last.x).length, 0);
});

test('집에 도착하면 아기가 많을수록 훨씬 큰 점수, 레벨 업', () => {
  const at = n => {
    const g = L.createGame(seeded(3));
    clear(g); giveBabies(g, n); g.lives = 2;
    const v = g.vines[1]; v.home = true;
    Object.assign(g, { phase: 'fly', left: null }); g.m.x = L.anchorX(v, g.time); g.m.y = v.y + v.len; g.m.vx = g.m.vy = 0;
    g.items = []; L.step(g, 1 / 60);
    assert.equal(g.lv, 2); assert.equal(g.tail.length, 0); assert.equal(g.saved, n);
    return { points: g.events.find(e => e.type === 'home').points, lives: g.lives };
  };
  assert.ok(at(8).points > at(4).points * 2.5);
  assert.equal(at(4).lives, 2); assert.equal(at(5).lives, 3);
});

test('물에 빠지면 하트와 아기 절반을 잃고 마지막 덩굴로 돌아온다', () => {
  const g = L.createGame(seeded(3));
  hop(g); clear(g); giveBabies(g, 5);
  const v = g.vine;
  Object.assign(g, { phase: 'fly', left: v, air: 0 }); g.m.vx = 0; g.m.vy = 500; g.m.x = v.x + 120;
  assert.ok(go(g, 3, q => q.phase === 'splash'));
  assert.equal(g.lives, 2); assert.equal(g.tail.length, 2);
  assert.ok(go(g, 3, q => q.phase === 'swing'));
  assert.equal(g.vine, v);
});

test('하트를 다 잃으면 한 번만 끝난다', () => {
  const g = L.createGame(seeded(3));
  for (let i = 0; i < 3; i++) { g.hippos = []; g.phase = 'fly'; g.left = g.vine; g.air = 0; g.m.y = 560; g.m.vy = 300; go(g, 3, q => q.over || q.phase === 'swing'); }
  assert.ok(g.over);
  assert.equal(types(g).filter(t => t === 'over').length, 1);
  const { time } = g;
  go(g, 1); assert.equal(g.time, time); assert.equal(L.release(g), false);
});

test('하마 등에 떨어지면 다음 덩굴 쪽으로 튕겨 오른다', () => {
  let ok = 0;
  for (let s = 1; s < 25; s++) {
    const g = L.createGame(seeded(s));
    clear(g);
    const v = g.vines[1], x = (g.vine.x + v.x) / 2 + 30;
    g.hippos = [{ x, dip: 0 }];
    Object.assign(g, { phase: 'fly', left: g.vine, air: 0 }); Object.assign(g.m, { x, y: 480, vx: 60, vy: 200 });
    go(g, 1, q => types(q).includes('hippo'));
    assert.ok(types(g).includes('hippo'));
    if (go(g, 3, q => q.phase === 'swing') && g.vine === v) ok++;
  }
  assert.ok(ok >= 20, ok + '/24');
});

test('덩굴은 금이 간 걸 알려준 뒤에 끊어진다', () => {
  const g = L.createGame(seeded(3));
  clear(g); g.hippos = [];
  g.vine.tear = 5;
  assert.ok(go(g, 20, q => types(q).includes('snap')));
  assert.deepEqual(types(g).filter(t => t === 'crack' || t === 'snap'), ['crack', 'crack', 'snap']);
  assert.equal(g.phase, 'fly');
});

test('첫 덩굴과 집 덩굴은 끊어지지 않는다', () => {
  const g = L.createGame(seeded(3));
  go(g, 40);
  assert.equal(g.phase, 'swing');
  assert.ok(g.vines.filter(v => v.home).every(v => !v.tear));
});

test('벌: 아기가 있으면 둘이 놀라 떨어지고, 없으면 하트를 잃는다', () => {
  for (const [n, lives, left] of [[4, 3, 2], [0, 2, 0]]) {
    const g = L.createGame(seeded(3));
    clear(g); giveBabies(g, n);
    g.bees = [{ x: g.m.x, y: g.m.y - Math.sin(g.time * CFG.bee.speed) * CFG.bee.range, p: 0, hit: false }];
    go(g, 0.1);
    assert.equal(g.lives, lives); assert.equal(g.tail.length, left);
    go(g, 0.2); assert.equal(g.lives, lives, '같은 벌에게 두 번 쏘이지 않는다');
  }
});

test('악어는 물 위로 나왔을 때만, 닿은 아기부터 아래를 물어 간다', () => {
  const g = L.createGame(seeded(3));
  clear(g); giveBabies(g, 9);
  Object.assign(g, { phase: 'x', air: -99 }); // 원숭이를 세워 둔다
  g.m.x = 120; g.m.y = 330;
  go(g, 1);
  g.phase = 'fly'; // 악어는 물에 빠진 동안에는 물지 않는다
  g.crocs = [{ x: 120, p: 0 }];
  let bit = null;
  for (let t = 0; t < 6 && !bit; t += 1 / 120) {
    Object.assign(g, { air: 0, left: g.vine }); Object.assign(g.m, { x: 120, y: 330, vx: 0, vy: 0 });
    const up = L.crocUp(g.crocs[0], g.time);
    L.step(g, 1 / 120);
    if (types(g).includes('bite')) bit = Math.max(up, L.crocUp(g.crocs[0], g.time));
  }
  assert.ok(bit >= 0.25);
  assert.ok(g.tail.length > 0 && g.tail.length < 9, '남은 ' + g.tail.length);
  assert.equal(g.lives, CFG.lives);
});

test('어느 레벨이든 다음 덩굴로 갈 틈이 충분하다 (움직여도)', () => {
  for (let lv = 1; lv <= 25; lv++) for (let s = 1; s <= 4; s++) {
    const g = L.createGame(seeded(s * 97)), last = g.vines[g.vines.length - 1];
    g.madeLv = lv; g.madeIn = 0;
    for (let k = 0; k < 4; k++) { Object.assign(g, { phase: 'x', air: -9 }); g.m.x = g.vines[g.vines.length - 1].x; L.step(g, 1 / 60); }
    const V = g.vines.slice(g.vines.indexOf(last));
    for (let i = 1; i < V.length; i++) for (const k of [-1, 0, 1]) {
      const w = (V[i].move ? V[i].move.w : 0) + (V[i - 1].move ? V[i - 1].move.w : 0), { secs, ok } = L.windowOf(V[i - 1], V[i], w * k);
      assert.ok(secs >= 0.09, `lv ${lv}: ${secs}`);
      if (!k) assert.ok(ok.some(o => o.a > CFG.perfect[0] - 0.05 && o.a < CFG.perfect[1] + 0.05), '공중제비로도 갈 수 있다');
    }
  }
});

test('레벨은 끝없이 어려워지되 바닥이 있다', () => {
  for (let lv = 2; lv < 60; lv++) {
    const a = L.levelAt(lv - 1), b = L.levelAt(lv);
    assert.ok(b.win <= a.win && b.win >= 0.09 && b.pace >= a.pace && b.pace <= 1.45 && b.vines >= a.vines && b.gap[1] <= 345);
    assert.ok(!b.tear || b.tear >= 3);
  }
});

test('지나간 것은 치워서 계속 쌓이지 않는다', () => {
  const g = L.createGame(seeded(5));
  for (let i = 0; i < 60 * 240 && !g.over; i++) { if (L.willGrab(g)) L.release(g); g.lives = 3; L.step(g, 1 / 60); g.events = []; }
  assert.ok(g.lv > 8, '레벨 ' + g.lv);
  assert.ok(g.vines.length < 20 && g.items.length < 60 && g.bees.length < 20);
});
