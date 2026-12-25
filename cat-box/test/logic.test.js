const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');

const DIRS = Object.keys(L.DIRS);
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// 그림으로 판 만들기. 숫자: 냥이, 대문자 A~: 잠꾸러기, a~: 상자, *: 츄르, .: 빈칸
function board(rows, next = []) {
  const g = L.createGame(seeded(7));
  g.grid = Array(36).fill(null);
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '.') return;
    const p = { id: g.nextId++, type: 'cat', kind: 0 };
    if (c === '*') { p.type = 'churu'; p.kind = -1; }
    else if (/\d/.test(c)) p.kind = +c;
    else if (/[A-F]/.test(c)) { p.type = 'sleepy'; p.kind = c.charCodeAt(0) - 65; }
    else { p.type = 'box'; p.kind = c.charCodeAt(0) - 97; }
    g.grid[y * 6 + x] = p;
  }));
  // 규칙만 볼 때는 짝이 없는 냥이를 들여보낸다
  g.next = next.length ? next : [{ id: 9001, type: 'cat', kind: 5, lane: 0 }];
  g.events = [];
  return g;
}
const show = g => Array.from({ length: 6 }, (_, y) => g.grid.slice(y * 6, y * 6 + 6).map(p =>
  !p ? '.' : p.type === 'churu' ? '*' : p.type === 'cat' ? p.kind
    : String.fromCharCode(p.kind + (p.type === 'box' ? 97 : 65))).join(''));
const kinds = g => g.events.map(e => e.type);
const ev = (g, type) => g.events.filter(e => e.type === type);

test('처음에는 붙어 있는 셋이 없다', () => {
  for (let s = 1; s < 200; s++) {
    const g = L.createGame(seeded(s));
    assert.equal(L.count(g), L.CFG.start);
    assert.equal(L.groups(g).length, 0);
    assert.equal(g.next.length, L.levelAt(1).spawn);
  }
});

test('네 방향 모두 벽까지 순서대로 미끄러진다', () => {
  const rows = ['......', '.0.1..', '......', '......', '.2....', '......'];
  const want = {
    left: ['......', '01....', '......', '......', '2.....', '......'],
    right: ['......', '....01', '......', '......', '.....2', '......'],
    up: ['.0.1..', '.2....', '......', '......', '......', '......'],
    down: ['......', '......', '......', '......', '.0....', '.2.1..'],
  };
  for (const dir of DIRS) {
    const g = board(rows);
    L.slide(g, dir);
    assert.deepEqual(show(g), want[dir], dir);
  }
});

test('셋이 붙으면 나가고 점수가 오른다', () => {
  const g = board(['0.0..0']);
  assert.ok(L.tilt(g, 'left'));
  const pop = ev(g, 'pop');
  assert.equal(pop.length, 1);
  assert.equal(pop[0].cats.length, 3);
  assert.equal(g.freed, 3);
  assert.ok(g.score >= 30);
});

test('둘만 붙으면 안 나간다, 대각선도 안 된다', () => {
  const g = board(['0..0..', '1.....', '.0....']);
  L.tilt(g, 'left');
  assert.equal(ev(g, 'pop').length, 0);
  assert.equal(g.streak, 0);
});

test('빠져나간 자리로 다시 미끄러져 연쇄가 난다', () => {
  const g = board(['1.....', '1.....', '000..1']);
  g.grid[12].kind = 0;
  L.tilt(g, 'left');
  const pop = ev(g, 'pop');
  assert.deepEqual(pop.map(e => e.chain), [1, 2]);
  assert.equal(pop[1].cats[0].kind, 1);
  assert.ok(pop[1].gain > pop[0].gain);
});

test('이미 쏠린 쪽으로 기울이면 수를 쓰지 않는다', () => {
  const g = board(['01....', '10....']);
  const before = show(g);
  assert.equal(L.tilt(g, 'left'), false);
  assert.deepEqual(kinds(g), ['bump']);
  assert.deepEqual(show(g), before);
  assert.equal(g.turns, 0);
  assert.equal(g.next.length, 1);
});

test('새 냥이는 기울인 반대쪽에서 들어와 쏠린 채로 멈춘다', () => {
  for (const dir of DIRS) {
    const g = L.createGame(seeded(31));
    if (!L.tilt(g, dir)) continue;
    assert.equal(L.slide(g, dir).length, 0, dir);
    assert.equal(ev(g, 'enter')[0].dir, dir);
  }
});

test('한꺼번에 들어올 때는 서로 다른 줄로 들어온다', () => {
  for (let s = 1; s < 50; s++) {
    const g = L.createGame(seeded(s));
    if (!L.tilt(g, 'down')) continue;
    const cats = ev(g, 'enter')[0].cats;
    assert.equal(new Set(cats.map(c => c.at % 6)).size, cats.length);
  }
});

test('새 냥이는 정해진 줄로 들어온다', () => {
  for (const dir of DIRS) {
    const g = board(['......', '......', '..1...'], [{ id: 9001, type: 'cat', kind: 5, lane: 4 }]);
    L.tilt(g, dir);
    const at = ev(g, 'enter')[0].cats[0].at;
    assert.equal(dir === 'left' || dir === 'right' ? Math.floor(at / 6) : at % 6, 4, dir);
  }
});

test('그 줄이 막혔으면 가장 가까운 줄로 들어온다', () => {
  const g = board(['1.....', '012340', '......'], [{ id: 9001, type: 'cat', kind: 5, lane: 1 }]);
  L.tilt(g, 'right');
  assert.ok([0, 2].includes(Math.floor(ev(g, 'enter')[0].cats[0].at / 6)));
});

test('택배 상자는 옆에서 냥이가 나가면 열린다', () => {
  const g = board(['000.b.']);
  // 1턴에 바로 터지므로 상자가 붙은 뒤 옆에서 나간다
  L.tilt(g, 'left');
  assert.equal(ev(g, 'open').length, 1);
  assert.equal(g.grid.filter(p => p && p.type === 'box').length, 0);
  assert.ok(g.grid.some(p => p && p.type === 'cat' && p.kind === 1));
});

test('상자끼리는 셋이 붙어도 안 나간다', () => {
  const g = board(['a.a.a.']);
  L.tilt(g, 'left');
  assert.equal(ev(g, 'pop').length, 0);
});

test('잠꾸러기는 안 움직이고 길을 막는다', () => {
  const g = board(['..B..0']);
  L.tilt(g, 'left');
  assert.equal(show(g)[0].slice(0, 4), '..B0');
});

test('잠꾸러기는 옆에서 냥이가 나가면 깨서 미끄러진다', () => {
  const g = board(['..B0.0', '.....0']);
  g.grid[11] = null; g.grid[9] = { id: 500, type: 'sleepy', kind: 0 };
  L.tilt(g, 'left');
  assert.equal(ev(g, 'wake').length, 1);
  assert.equal(g.grid.filter(p => p && p.type === 'sleepy').length, 0);
  assert.equal(L.slide(g, 'left').length, 0);
});

test('꽉 껴서 아무도 못 들어오면 잠꾸러기가 깨고 갇힌 빈칸이 풀린다', () => {
  const g = board(['012D4.', '123401', '234012', '340123', '401234', '012340']);
  L.tilt(g, 'right');
  assert.equal(ev(g, 'wake').length, 1);
  assert.equal(ev(g, 'enter').length, 1);
  assert.equal(show(g)[0], '501234');
  assert.equal(g.over, true);
});

test('잠꾸러기도 같은 냥이 셋에 낄 수 있다', () => {
  const g = board(['..A0.0']);
  L.tilt(g, 'left');
  assert.equal(ev(g, 'pop')[0].cats.length, 3);
});

test('다섯을 한 번에 내보내면 츄르가 나온다', () => {
  const g = board(['00.000']);
  L.tilt(g, 'left');
  assert.equal(ev(g, 'gift').length, 1);
  assert.equal(g.grid.filter(p => p && p.type === 'churu').length, 1);
});

test('셋만 내보내면 츄르는 없다', () => {
  const g = board(['00.0..']);
  L.tilt(g, 'left');
  assert.equal(ev(g, 'gift').length, 0);
});

test('츄르가 부딪힌 냥이 종류는 모두 나온다', () => {
  const g = board(['1....*', '......', '...1..', '..2..1']);
  L.tilt(g, 'left');
  const pop = ev(g, 'pop')[0];
  assert.ok(pop.churu);
  assert.equal(pop.cats.length, 3);
  assert.ok(pop.cats.every(c => c.kind === 1));
  assert.equal(g.grid.filter(p => p && (p.type === 'churu' || p.kind === 1)).length, 0);
});

test('츄르는 벽에 닿으면 그대로 남는다', () => {
  const g = board(['1....*']);
  L.tilt(g, 'right');
  assert.equal(g.grid.filter(p => p && p.type === 'churu').length, 1);
});

test('싹 비우면 보너스를 받고 새 냥이가 들어온다', () => {
  const g = board(['00.0..']);
  L.tilt(g, 'left');
  assert.equal(ev(g, 'clear').length, 1);
  assert.ok(g.score >= L.CFG.clearBonus);
  assert.ok(L.count(g) > 0);
});

test('연속으로 내보내면 점수가 불어난다', () => {
  const a = board(['00.0..']), b = board(['00.0..']);
  b.streak = 5;
  L.tilt(a, 'left'); L.tilt(b, 'left');
  assert.ok(b.score > a.score);
  assert.equal(b.streak, 6);
});

test('꽉 차서 못 움직이면 끝, 그 뒤에는 기울일 수 없다', () => {
  const rows = ['012340', '123401', '234012', '340123', '401234', '01234.'];
  const g = board(rows);
  L.tilt(g, 'right');
  assert.equal(g.over, true);
  assert.equal(kinds(g).pop(), 'over');
  assert.equal(L.tilt(g, 'left'), false);
});

test('빈칸이 있으면 끝나지 않는다', () => {
  assert.equal(L.stuck(board(['012340', '123401', '234012', '340123', '401234', '01.234'])), false);
});

test('빼낸 수로 레벨이 오르고 끝없이 어려워진다', () => {
  const g = board(['00.0..']);
  g.freed = L.levelAt(2).goal - 1;
  L.tilt(g, 'left');
  assert.equal(g.lv, 2);
  assert.equal(ev(g, 'level').length, 1);
  for (let lv = 1; lv < 40; lv++) {
    const a = L.levelAt(lv), b = L.levelAt(lv + 1);
    assert.ok(b.goal > a.goal);
    assert.ok(b.spawn >= a.spawn && b.kinds >= a.kinds && b.box >= a.box);
  }
});

test('냥이 종류가 늘면 상자도 커지고, 냥이들의 이웃은 그대로다', () => {
  for (let lv = 1; lv < 20; lv++) {
    const a = L.levelAt(lv), b = L.levelAt(lv + 1);
    assert.equal(b.size > a.size, b.kinds > a.kinds, '레벨 ' + (lv + 1));
  }
  const g = board(['00.0..', '......', '12....', '21....']);
  g.lv = 3; g.freed = L.levelAt(4).goal - 1;
  L.tilt(g, 'left');
  const e = ev(g, 'grow')[0];
  assert.deepEqual([e.from, e.size, g.size, g.grid.length], [6, 7, 7, 49]);
  assert.deepEqual([14, 15, 21, 22].map(i => g.grid[i].kind), [1, 2, 2, 1]);
  assert.ok(g.next.every(p => p.lane < 7));
  assert.ok(L.tilt(g, 'right'));
});

// 화면은 이벤트만 보고 그리므로, 이벤트를 따라가면 실제 판과 같아야 한다
test('이벤트를 그대로 재생하면 판과 일치한다', () => {
  for (let s = 1; s <= 40; s++) {
    const rng = seeded(s * 13), g = L.createGame(rng), at = new Map(), type = new Map();
    g.freed = 480; g.lv = 5; // 상자와 잠꾸러기까지 나오는 레벨
    g.grid.forEach((p, i) => { if (p) { at.set(p.id, i); type.set(p.id, p.type); } });
    while (!g.over && g.turns < 400) {
      L.tilt(g, DIRS[Math.floor(rng() * 4)]);
      for (const e of g.events.splice(0)) {
        if (e.type === 'slide') e.moves.forEach(m => { assert.equal(at.get(m.id), m.from); at.set(m.id, m.to); });
        if (e.type === 'pop') { e.cats.forEach(c => { assert.equal(at.get(c.id), c.at); at.delete(c.id); }); if (e.churu) at.delete(e.churu.id); }
        if (e.type === 'grow') at.forEach((i, id) => at.set(id, Math.floor(i / e.from) * e.size + i % e.from));
        if (e.type === 'gift') { at.set(e.id, e.at); type.set(e.id, 'churu'); }
        if (e.type === 'enter') e.cats.forEach(c => { at.set(c.id, c.at); type.set(c.id, c.cat); });
        if (e.type === 'open' || e.type === 'wake') type.set(e.id, 'cat');
      }
      const real = g.grid.map((p, i) => p && [p.id, i, p.type].join()).filter(Boolean).sort();
      assert.deepEqual([...at].map(([id, i]) => [id, i, type.get(id)].join()).sort(), real);
      assert.equal(L.groups(g).length, 0);
    }
  }
});
