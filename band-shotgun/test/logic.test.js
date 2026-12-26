const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DT = 1 / 60;
const has = (g, t) => g.events.filter(e => e.type === t).length;
const run = (g, s, each) => { for (let t = 0; t < s - 1e-9; t += DT) { L.step(g, DT); if (each) each(g); } };
// 새로 생기는 것 없이 조용한 공연
function stage(lv = 1, seed = 3) { const g = L.createGame(seeded(seed)); Object.assign(g, { lv, phase: 'song', nextBad: 1e9, nextStunt: 1e9, nextRun: 1e9 }); return g; }
const bad = (g, i, kind = 'boo', max = 99) => Object.assign(g.seats[i], { kind, t: 0, max, hp: kind === 'sign' ? 2 : 1 });
const fire = (g, i) => L.shoot(g, g.seats[i].x, g.seats[i].y);

test('불량 관객을 쏘면 뽁뽁이를 달고 얌전해져서 돌아온다', () => { const g = stage(); bad(g, 0); assert.ok(fire(g, 0)); assert.equal(has(g, 'hit'), 1); assert.equal(g.score, 100); assert.equal(g.seats[0].kind, ''); assert.ok(g.seats[0].out > 0 && g.seats[0].stuck); run(g, 2.5); assert.equal(g.seats[0].out, 0); });
test('옆자리까지 퍼지고, 한 번에 많이 맞힐수록 훨씬 크다', () => { const g = stage(); bad(g, 0); bad(g, 1); bad(g, 6); L.shoot(g, 92, 180); assert.equal(has(g, 'hit'), 3); assert.equal(g.score, 1800); assert.ok(g.score > 3 * 100 * 3); });
test('착한 관객을 똑바로 쏘면 분위기가 깨지고 연속이 끊긴다', () => { const g = stage(); g.combo = 4; const m = g.mood; fire(g, 2); assert.equal(has(g, 'fan'), 1); assert.ok(g.mood < m); assert.equal(g.combo, 0); assert.equal(g.score, 0); });
test('원 가장자리의 착한 관객은 숙여서 안 맞는다', () => { const g = stage(); bad(g, 0); fire(g, 0); assert.equal(has(g, 'fan'), 0); assert.ok(g.seats[1].duck > 0); });
test('불량 관객 여럿 사이에 낀 착한 관객은 안 맞는다', () => { const g = stage(); bad(g, 0); bad(g, 2); fire(g, 1); assert.equal(has(g, 'fan'), 0); assert.equal(has(g, 'hit'), 2); });
test('어느 자리의 불량 관객도 혼자 깨끗하게 맞힐 수 있다', () => { L.SEATS.forEach((s, i) => { const g = stage(); bad(g, i); const h = L.aimAt(g, s.x, s.y); assert.equal(h.fans.length, 0); assert.equal(h.member, null); assert.equal(h.seats.length, 1); }); });
test('두 발을 쏘면 장전하고, 그동안은 못 쏜다', () => { const g = stage(); bad(g, 0); fire(g, 0); assert.ok(!fire(g, 0)); run(g, CFG.gap + 0.02); bad(g, 9); assert.ok(fire(g, 9)); assert.equal(g.shells, 0); run(g, CFG.gap + 0.02); assert.ok(!fire(g, 0)); assert.equal(has(g, 'click'), 1); run(g, CFG.reload); assert.equal(g.shells, CFG.shells); assert.equal(has(g, 'ready'), 1); });
test('한 발 남기고 쉬면 알아서 채운다', () => { const g = stage(); bad(g, 0); fire(g, 0); assert.equal(g.shells, 1); run(g, CFG.idle + CFG.reload); assert.equal(g.shells, CFG.shells); });
test('멤버가 막으면 멤버만 맞고 삐친다', () => { const g = stage(); bad(g, 2); const m = g.band[0]; Object.assign(m, { act: 'go', t: 2.4 }); const b = L.where(m); L.shoot(g, b.x, b.y); assert.equal(has(g, 'member'), 1); assert.equal(has(g, 'hit'), 0); assert.ok(m.sulk > 0); assert.equal(m.act, 'home'); });
test('막 끼어든 멤버는 맞지 않는다', () => { const g = stage(), m = g.band[0]; Object.assign(m, { act: 'go', dir: 1, t: 2.4 }); const b = L.where(m), x = b.x + b.rx + CFG.ring - 4; assert.equal(L.blocker(g, x, b.y), undefined); assert.equal(L.blocker(g, b.x, b.y), m); });
test('산탄 원에 걸치기만 해도 멤버가 맞고, 불량 관객도 함께 맞는다', () => { const g = stage(), m = g.band[0]; bad(g, 13); Object.assign(m, { act: 'go', dir: 1, t: 2.4 }); const s = g.seats[13], x = s.x, y = s.y - 10; const h = L.aimAt(g, x, y); assert.equal(h.member, m); assert.ok(!h.wall); L.shoot(g, x, y); assert.equal(has(g, 'member'), 1); assert.equal(has(g, 'hit'), 1); assert.equal(g.combo, 0); });
test('산탄 원 밖의 멤버는 안 맞는다', () => { const g = stage(); const b = L.where(g.band[0]); assert.equal(L.caught(g, b.x, b.y - b.ry - CFG.ring - 2).length, 0); assert.equal(L.caught(g, b.x, b.y - b.ry - CFG.ring + 4).length, 1); });
test('제자리 멤버를 안 맞히고 마이크 앞과 모든 자리를 쏠 수 있다', () => { const g = stage(); for (const [x, y] of [...L.SEATS.map(s => [s.x, s.y]), CFG.mic]) assert.equal(L.blocker(g, x, y), undefined, `${x},${y}`); });
test('멤버는 묘기 전에 꼭 몸짓을 보인다', () => {
  const g = L.createGame(seeded(8)); g.lv = 9; const told = {}; let n = 0;
  run(g, 200, () => { g.mood = 90; for (const e of g.events) { if (e.type === 'tell') told[e.id] = g.time; if (e.type === 'go') { n++; assert.ok(g.time - told[e.id] >= CFG.tell - 0.02); } } g.events.length = 0; });
  assert.ok(n > 15);
});
test('묘기는 끊기지 않고 이어지고 끝나면 제자리로 온다', () => { for (const id in L.STUNT) for (const dir of [1, -1]) { const m = { id, act: 'go', t: 0, dir, col: 314 }; let p = L.where({ ...m, act: 'home' }); for (let t = 0; t <= L.STUNT[id]; t += DT) { const q = L.where({ ...m, t }); assert.ok(Math.hypot(q.x - p.x, q.y - p.y) < 30, `${id} ${t}`); p = q; } const h = L.where({ ...m, act: 'home' }); assert.ok(Math.hypot(h.x - p.x, h.y - p.y) < 8); } });
test('멤버에게 가려진 불량 관객은 시간이 멈춘다', () => { const g = stage(); Object.assign(g.band[2], { act: 'go', t: 0.6, col: g.seats[13].x }); const s = bad(g, 13, 'tomato'); let hid = 0; run(g, 2, () => { if (L.covered(g, s.x, s.y)) hid += DT; }); assert.ok(hid > 0.2); assert.ok(Math.abs(s.t - (2 - hid)) < 0.1); });
test('야유는 옆자리로 번지고 분위기를 깎는다', () => { const g = stage(), m = g.mood; bad(g, 8, 'boo', 1); run(g, 1.1); assert.equal(has(g, 'spread'), 1); const two = g.seats.filter(s => s.kind); assert.equal(two.length, 2); assert.ok(L.NEAR[8].includes(two.find(s => s.i !== 8).i)); assert.ok(g.mood < m); });
test('토마토는 다 겨누면 날아와 분위기를 깎는다', () => { const g = stage(), m = g.mood; bad(g, 4, 'tomato', 1); run(g, 1.1); assert.equal(has(g, 'tomato'), 1); assert.ok(g.mood < m - 3); });
test('팻말은 두 번 맞아야 한다', () => { const g = stage(3); bad(g, 4, 'sign'); fire(g, 4); assert.equal(has(g, 'crack'), 1); assert.equal(g.seats[4].kind, 'sign'); run(g, 0.3); fire(g, 4); assert.equal(has(g, 'hit'), 1); });
test('난입 관객은 마이크까지 달려가 뺏고, 쏘면 막는다', () => { const g = stage(2), m = g.mood; L.addRun(g, L.songAt(2)); run(g, 8); assert.equal(has(g, 'steal'), 1); assert.equal(g.runs.length, 0); assert.ok(g.mood < m); const h = stage(2); L.addRun(h, L.songAt(2)); run(h, 1.5); L.shoot(h, h.runs[0].x, h.runs[0].y); assert.equal(has(h, 'hit'), 1); assert.equal(h.runs.length, 0); });
test('난입 관객은 충분히 보인 다음에만 마이크를 뺏는다', () => {
  for (const lv of [2, 6, 14, 30]) for (let k = 1; k <= 6; k++) {
    const g = L.createGame(seeded(k * 97)), seen = {}; g.lv = lv; let prev = [];
    run(g, 37, () => { g.mood = 90; for (const r of prev) if (r.done) assert.ok(seen[r.id] >= CFG.seen - 0.05, `${lv} ${seen[r.id]}`); prev = g.runs.slice(); for (const r of prev) if (!L.blocker(g, r.x, r.y)) seen[r.id] = (seen[r.id] || 0) + DT; g.events.length = 0; });
  }
});
test('변장한 멤버를 쏘면 보컬이 삐친다', () => { const g = stage(5); bad(g, 3, 'spy', 6); g.band[1].act = 'spy'; assert.equal(L.bads(g).length, 0); fire(g, 3); assert.equal(has(g, 'member'), 1); assert.ok(g.band[1].sulk > 0); run(g, 0.1); assert.equal(g.band[1].act, 'home'); });
test('게이지가 차면 장전 없이 난사하는 솔로가 온다', () => { const g = stage(); g.hype = CFG.hype - 1; bad(g, 0); fire(g, 0); assert.equal(has(g, 'solo'), 1); const m = g.mood; bad(g, 8); for (let i = 0; i < 6; i++) { run(g, 0.2); fire(g, 8); bad(g, 8); g.seats[8].out = 0; } assert.ok(g.solo > 0 && !g.reload); assert.ok(g.mood >= m); run(g, CFG.solo); assert.equal(g.solo, 0); });
test('곡이 끝나면 분위기만큼 점수를 받고 다음 곡으로 간다', () => { const g = stage(); g.mood = 50; run(g, CFG.song + 0.1); assert.equal(g.phase, 'clear'); assert.equal(g.score, 500); assert.ok(!L.shoot(g, 100, 100)); run(g, CFG.clear); assert.equal(g.lv, 2); });
test('분위기가 바닥나면 끝난다', () => { const g = stage(); g.mood = 1; bad(g, 0, 'tomato', 0.1); run(g, 0.3); assert.ok(g.over); assert.equal(has(g, 'over'), 1); assert.ok(!fire(g, 0)); });
test('곡마다 새 관객과 멤버 버릇이 늘고 끝없이 어려워진다', () => { const S = L.songAt; assert.equal(S(1).run, 0); assert.deepEqual(S(1).band, ['guitar']); assert.ok(S(2).run > 0 && S(3).sign > 0 && S(4).pack > 1 && S(5).spy > 0 && S(6).dark); assert.ok(S(20).harm > S(10).harm && S(10).every < S(2).every); });
test('오래 돌려도 값이 범위를 벗어나지 않는다', () => { for (let k = 1; k <= 4; k++) { const r = seeded(k), g = L.createGame(seeded(k + 50)); run(g, 150, () => { if (!g.over) g.mood = Math.max(g.mood, 30); if (r() < 0.05) L.shoot(g, r() * 480, r() * 480); assert.ok(g.mood >= 0 && g.mood <= CFG.max && g.shells >= 0 && g.shells <= CFG.shells && Number.isFinite(g.score)); assert.ok(L.bads(g).length <= 17); g.events.length = 0; }); assert.ok(g.lv > 2); } });
