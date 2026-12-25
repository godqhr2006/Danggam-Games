// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 길이는 480 × 640 화면 기준, 시간은 초, 오차는 퍼센트포인트
  const CFG = {
    w: 480, h: 640,
    board: { x: 240, y: 424 },
    lives: 3,
    enter: 0.35, verdict: 0.6, judge: 1.75, // 간식이 놓이는 시간, 자른 뒤 판정까지, 다음 주문까지
    perfect: 1, great: 2.5, good: 5,        // 이만큼까지 봐준다. 그 밖은 레벨마다 다른 tol
    points: { perfect: 300, great: 150, good: 80, ok: 30 },
    speed: 50,                              // 남은 시간이 많을수록 더 받는 점수
    comboMax: 10, comboBonus: 0.2, heal: 5, // 딱 좋아 이상이 이어지면 배율, heal번마다 하트 하나
    gap: 13,                                // 첫 칼질 뒤 조각 사이가 벌어지는 거리
    pit: 23, clang: 1.2,                    // 딱딱한 씨 반지름, 씨를 치면 잃는 시간
    peek: 1.5,                              // 보자기를 덮기 전에 보여 주는 시간
    spin: 0.75, slide: { w: 70, f: 1.5 },   // 도는 접시, 미끄러지는 도마
    rush: { n: 6, gap: 0.85, gravity: 620, perfect: 2.5, great: 6, good: 13, graze: 0.1, scale: 0.62,
      points: { perfect: 150, great: 80, good: 40, ok: 10 }, all: 300 },
    // 나눠 준 수(at)로 어려워진다. 6 다음은 levelAt이 계속 만든다
    // first: 이 레벨에서 맨 처음 나오는 주문, 나머지는 나올 확률
    levels: [
      { at: 0,  time: 12,  tol: 13, foods: 1 },
      { at: 3,  time: 10,  tol: 11, foods: 2, bite: 0.35 },
      { at: 6,  time: 9.5, tol: 10, foods: 3, bite: 0.3, ratio: 0.45, first: 'ratio' },
      { at: 10, time: 9,   tol: 9,  foods: 3, bite: 0.3, ratio: 0.35, pit: 0.25, move: 0.3, first: 'pit' },
      { at: 14, time: 9,   tol: 8.5, foods: 3, bite: 0.3, ratio: 0.3, pit: 0.15, move: 0.3, berry: 0.2, three: 0.25, first: 'berry' },
      { at: 19, time: 8,   tol: 8,  foods: 3, bite: 0.3, ratio: 0.35, pit: 0.15, move: 0.35, berry: 0.15, three: 0.2, cover: 0.25, first: 'cover' },
    ],
  };

  function levelAt(lv) {
    const n = CFG.levels.length, last = CFG.levels[n - 1], k = lv - n;
    if (k <= 0) return CFG.levels[lv - 1];
    return Object.assign({}, last, {
      at: last.at + 6 * k, time: Math.max(3.6, last.time - 0.55 * k), tol: Math.max(5, last.tol - 0.5 * k),
      move: Math.min(0.6, last.move + 0.04 * k), ratio: Math.min(0.55, last.ratio + 0.03 * k), first: null,
    });
  }

  /* ---------- 도형 ---------- */
  const TAU = Math.PI * 2;

  // 점들을 지나는 매끈한 닫힌 곡선
  function curve(pts, per = 6) {
    const out = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [-1, 0, 1, 2].map(k => pts[(i + k + n) % n]);
      for (let j = 0; j < per; j++) {
        const t = j / per, f = m => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t);
        out.push([f(0), f(1)]);
      }
    }
    return out;
  }
  function polar(fn, n = 72) {
    return Array.from({ length: n }, (_, i) => { const a = i / n * TAU, r = fn(a); return [Math.cos(a) * r, Math.sin(a) * r]; });
  }
  const oval = (rx, ry) => polar(a => rx * ry / Math.hypot(ry * Math.cos(a), rx * Math.sin(a)));

  // 간식 모양. 그림(draw.js)도 이 좌표를 그대로 쓴다. tier: 나오기 시작하는 단계
  const FOODS = {
    melon: { tier: 1, make: () => oval(112, 90) },
    cookie: { tier: 1, make: () => oval(98, 98) },
    egg: { tier: 1, make: rng => { // 부칠 때마다 다른 모양
      const w = [2, 3, 4, 5].map(k => [k, (0.05 + rng() * 0.08) * (k > 3 ? 0.7 : 1), rng() * TAU]);
      return polar(a => 98 * (1 + w.reduce((s, [k, m, p]) => s + m * Math.sin(a * k + p), 0)));
    } },
    pear: { tier: 1, make: () => curve([[0, -118], [28, -100], [36, -58], [62, -10], [78, 42], [56, 92], [0, 108], [-60, 90], [-80, 38], [-58, -14], [-32, -60], [-24, -100]]) },
    strawberry: { tier: 2, make: () => curve([[0, -84], [48, -88], [92, -56], [88, 0], [54, 62], [8, 106], [-14, 104], [-60, 58], [-90, 0], [-90, -54], [-46, -88]]) },
    fish: { tier: 2, make: () => curve([[-122, 4], [-102, -40], [-50, -64], [6, -60], [48, -30], [70, -20], [104, -58], [126, -50], [116, 0], [126, 48], [104, 58], [68, 24], [40, 40], [-10, 62], [-66, 60], [-106, 38]]) },
    mushroom: { tier: 2, make: () => curve([[-112, 2], [-96, -54], [-46, -94], [16, -98], [76, -72], [110, -20], [104, 18], [62, 26], [38, 30], [42, 72], [30, 102], [-16, 104], [-32, 72], [-28, 28], [-76, 26]]) },
    pizza: { tier: 2, make: () => curve([[-92, -74], [-40, -94], [22, -96], [88, -78], [98, -56], [78, -26], [42, 36], [14, 98], [-2, 104], [-18, 84], [-54, 10], [-90, -44]]) },
    carrot: { tier: 2, make: () => curve([[-116, 4], [-84, -24], [-26, -46], [40, -60], [88, -54], [106, -16], [100, 34], [62, 58], [0, 48], [-64, 32]]) },
    banana: { tier: 3, make: () => curve([[-116, -52], [-100, -66], [-86, -44], [-50, -4], [0, 14], [54, 2], [92, -38], [104, -66], [120, -58], [118, -22], [86, 36], [32, 68], [-28, 66], [-82, 28], [-110, -20]]) },
    donut: { tier: 3, hole: () => oval(34, 34), make: () => oval(104, 98) },
    avocado: { tier: 9, make: () => curve([[4, -116], [40, -92], [54, -40], [82, 14], [80, 66], [40, 102], [-14, 106], [-66, 82], [-84, 30], [-62, -26], [-40, -84]]) },
    cake: { tier: 9, make: () => curve([[-96, -84], [-50, -90], [0, -90], [50, -90], [96, -84], [100, -40], [100, 40], [96, 84], [50, 90], [0, 90], [-50, 90], [-96, 84], [-100, 40], [-100, -40]]) },
  };

  function area(poly) {
    let s = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) s += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
    return s / 2;
  }
  const side = (l, p) => (l.b[0] - l.a[0]) * (p[1] - l.a[1]) - (l.b[1] - l.a[1]) * (p[0] - l.a[0]);
  const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

  // 직선 l에서 s쪽(±1)만 남긴다. 오목한 모양이라 조각이 나뉘어도 넓이는 맞다
  function clip(poly, l, s) {
    const out = [];
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const p = side(l, poly[j]) * s, q = side(l, poly[i]) * s;
      if ((p > 0) !== (q > 0)) out.push(mix(poly[j], poly[i], p / (p - q)));
      if (q > 0) out.push(poly[i]);
    }
    return out;
  }
  function inside(poly, x, y) {
    let on = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[i], [bx, by] = poly[j];
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) on = !on;
    }
    return on;
  }
  // 직선이 도형을 지나는 토막들 [[p, q], ...]
  function chords(poly, l) {
    const hits = [], dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1];
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const p = side(l, poly[j]), q = side(l, poly[i]);
      if ((p > 0) !== (q > 0)) hits.push(mix(poly[j], poly[i], p / (p - q)));
    }
    hits.sort((p, q) => (p[0] - q[0]) * dx + (p[1] - q[1]) * dy);
    const out = [];
    for (let i = 0; i + 1 < hits.length; i += 2) out.push([hits[i], hits[i + 1]]);
    return out;
  }

  // 가장자리 점 at을 가운데로 동그랗게 한 입 베어 문다. 깔끔하게 안 되면 null
  function bite(poly, at, r) {
    const n = poly.length, [cx, cy] = poly[at], cut = poly.map(p => Math.hypot(p[0] - cx, p[1] - cy) < r);
    let from = at, to = at;
    while (cut[(from - 1 + n) % n]) { from--; if (at - from > n / 2) return null; }
    while (cut[(to + 1) % n]) { to++; if (to - at > n / 2) return null; }
    if (cut.filter(Boolean).length !== to - from + 1) return null; // 다른 데까지 베인다
    const edge = (i, j) => { // 원과 만나는 점
      let p = poly[(i + n) % n], q = poly[(j + n) % n];
      for (let k = 0; k < 18; k++) { const m = mix(p, q, 0.5); if (Math.hypot(m[0] - cx, m[1] - cy) < r) q = m; else p = m; }
      return p;
    };
    const p = edge(from - 1, from), q = edge(to + 1, to);
    const a = Math.atan2(p[1] - cy, p[0] - cx);
    let b = Math.atan2(q[1] - cy, q[0] - cx);
    const mid = (a + ((b - a + TAU) % TAU) / 2);
    const ccw = inside(poly, cx + Math.cos(mid) * r, cy + Math.sin(mid) * r);
    const sweep = ccw ? (b - a + TAU) % TAU : -((a - b + TAU) % TAU);
    const out = [];
    for (let i = to + 1; i < from + n; i++) out.push(poly[i % n]);
    for (let i = 0; i <= 10; i++) out.push([cx + Math.cos(a + sweep * i / 10) * r, cy + Math.sin(a + sweep * i / 10) * r]);
    return out;
  }

  /* ---------- 간식 ---------- */
  const between = (g, a, b) => a + g.rng() * (b - a);
  const pick = (g, list) => list[Math.floor(g.rng() * list.length)];

  function makeFood(g, kind, { bitten = false, size = 1 } = {}) {
    const F = FOODS[kind];
    let poly = F.make(g.rng);
    const hole = F.hole ? F.hole() : null;
    let bites = 0;
    for (let i = 0; bitten && i < 8 && !bites; i++) {
      const next = bite(poly, Math.floor(g.rng() * poly.length), between(g, 26, hole ? 34 : 44));
      if (next && area(next) / area(poly) > 0.6) { poly = next; bites++; }
    }
    const k = Math.sqrt(27000 / Math.abs(area(poly))) * size; // 어떤 모양이든 크기는 비슷하게
    const stretch = between(g, 0.93, 1.08), flip = g.rng() < 0.5 ? -1 : 1, skew = between(g, -0.12, 0.12);
    const food = { kind, poly, hole, bites, m: [k * stretch * flip, 0, k * skew, k / stretch], x: 0, y: 0, rot: g.rng() * TAU, pit: null, berries: [] };
    food.whole = Math.abs(area(poly)) - (hole ? Math.abs(area(hole)) : 0);
    // 눈에 보이는 가운데(테두리 상자)를 원점에 맞춘다. 무게중심은 알려주지 않는다
    const all = poly.map(p => toWorld(food, p));
    const wide = Math.max(...[0, 1].map(i => Math.max(...all.map(p => p[i])) - Math.min(...all.map(p => p[i]))));
    if (wide > 300) { food.m = food.m.map(v => v * 300 / wide); all.forEach(p => { p[0] *= 300 / wide; p[1] *= 300 / wide; }); }
    const mid = i => (Math.min(...all.map(p => p[i])) + Math.max(...all.map(p => p[i]))) / 2;
    food.ox = -mid(0); food.oy = -mid(1);
    food.seed = Math.floor(g.rng() * 1000);
    return food;
  }

  function toWorld(f, [px, py]) {
    const [a, b, c, d] = f.m, x = a * px + c * py, y = b * px + d * py, s = Math.sin(f.rot), k = Math.cos(f.rot);
    // ox, oy는 돌리기 전 각도 기준이 아니라 함께 돈다
    const X = x * k - y * s, Y = x * s + y * k;
    return [X + f.x + (f.ox || 0), Y + f.y + (f.oy || 0)];
  }
  function toLocal(f, [wx, wy]) {
    const [a, b, c, d] = f.m, s = Math.sin(f.rot), k = Math.cos(f.rot);
    const X = wx - f.x - (f.ox || 0), Y = wy - f.y - (f.oy || 0), x = X * k + Y * s, y = -X * s + Y * k, det = a * d - b * c;
    return [(d * x - c * y) / det, (a * y - b * x) / det];
  }
  const localLine = (f, l) => ({ a: toLocal(f, l.a), b: toLocal(f, l.b) });

  // 조각: 간식을 planes(직선과 남길 쪽)로 잘라 낸 것
  function piece(f, planes) {
    const cut = poly => planes.reduce((p, h) => clip(p, h.l, h.s), poly);
    const poly = cut(f.poly), hole = f.hole ? cut(f.hole) : [];
    const frac = (Math.abs(area(poly)) - Math.abs(area(hole))) / f.whole;
    let x = 0, y = 0, A = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const w = poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
      x += (poly[j][0] + poly[i][0]) * w; y += (poly[j][1] + poly[i][1]) * w; A += w * 3;
    }
    const [cx, cy] = A ? toWorld(f, [x / A, y / A]) : [f.x, f.y];
    const berries = f.berries.filter(b => planes.every(h => side(h.l, b) * h.s > 0)).length;
    return { planes, frac, cx, cy, ox: 0, oy: 0, berries, who: 0 };
  }

  // 조각 q를 직선 l(화면 좌표)로 둘로 가른다
  function split(f, q, l) {
    const L = localLine(f, { a: [l.a[0] - q.ox, l.a[1] - q.oy], b: [l.b[0] - q.ox, l.b[1] - q.oy] });
    return [1, -1].map(s => {
      const p = piece(f, q.planes.concat({ l: L, s }));
      p.ox = q.ox; p.oy = q.oy;
      return p;
    });
  }
  // 조각 안을 지나는 칼자국 길이
  function reach(f, q, l) {
    const L = localLine(f, { a: [l.a[0] - q.ox, l.a[1] - q.oy], b: [l.b[0] - q.ox, l.b[1] - q.oy] });
    const poly = q.planes.reduce((p, h) => clip(p, h.l, h.s), f.poly);
    return chords(poly, L).reduce((s, [p, r]) => { const u = toWorld(f, p), v = toWorld(f, r); return s + Math.hypot(u[0] - v[0], u[1] - v[1]); }, 0);
  }

  // 원하는 몫과 가장 크게 어긋난 정도(퍼센트포인트). 큰 조각은 많이 먹는 친구에게 간다
  function errorOf(pieces, goals) {
    const sum = goals.reduce((a, b) => a + b, 0);
    const a = pieces.map(p => p.frac).sort((x, y) => y - x), b = goals.map(v => v / sum).sort((x, y) => y - x);
    return Math.max(...b.map((v, i) => Math.abs(v - (a[i] || 0)))) * 100;
  }
  const berryOk = (f, pieces) => !f.berries.length || pieces.every(p => p.berries === f.berries.length / pieces.length);

  function hitsPit(f, l) {
    if (!f.pit) return false;
    const [px, py] = toWorld(f, f.pit), dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1];
    return Math.abs(dx * (py - l.a[1]) - dy * (px - l.a[0])) / Math.hypot(dx, dy) < CFG.pit;
  }

  // 각도 ang로 잘라 한쪽이 share가 되는 직선 (이분 탐색)
  function lineFor(f, ang, share, q = piece(f, [])) {
    const d = [Math.cos(ang), Math.sin(ang)], n = [-d[1], d[0]], want = share * q.frac;
    const at = off => { const x = f.x + n[0] * off, y = f.y + n[1] * off; return { a: [x - d[0] * 200, y - d[1] * 200], b: [x + d[0] * 200, y + d[1] * 200] }; };
    // 남은 조각만 한 번 잘라 두고 넓이만 잰다
    const rest = p => q.planes.reduce((r, h) => clip(r, h.l, h.s), p), poly = rest(f.poly), hole = f.hole ? rest(f.hole) : [];
    const portion = (off, s) => {
      const l = at(off), L = localLine(f, { a: [l.a[0] - q.ox, l.a[1] - q.oy], b: [l.b[0] - q.ox, l.b[1] - q.oy] });
      return (Math.abs(area(clip(poly, L, s))) - Math.abs(area(clip(hole, L, s)))) / f.whole;
    };
    let lo = -230, hi = 230;
    const s = portion(hi, 1) < q.frac / 2 ? 1 : -1; // off이 커질 때 줄어드는 쪽을 잰다
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (portion(mid, s) > want) lo = mid; else hi = mid;
    }
    return at((lo + hi) / 2);
  }

  // 정답 각도가 전체에서 차지하는 비율. 풀 수 없는 주문을 걸러 낸다
  function ease(o, steps = 36) {
    if (o.goals.length > 2) return 1;
    const [p, q] = o.goals, shares = p === q ? [0.5] : [p / (p + q), q / (p + q)];
    let ok = 0;
    for (let i = 0; i < steps; i++) {
      if (shares.some(s => { const l = lineFor(o.food, i / steps * Math.PI, s); return !hitsPit(o.food, l) && berryOk(o.food, split(o.food, piece(o.food, []), l)); })) ok++;
    }
    return ok / steps;
  }

  /* ---------- 주문 ---------- */
  const BIG = ['bear', 'pig'], SMALL = ['chick', 'mouse'], SAME = ['bear', 'pig', 'cat', 'rabbit', 'frog', 'chick', 'mouse'];

  function friendsFor(g, goals) {
    const low = Math.min(...goals), even = goals.every(v => v === low), used = [];
    return goals.map(v => {
      const pool = (even ? SAME : v > low ? BIG : SMALL).filter(k => !used.includes(k));
      used.push(pick(g, pool));
      return { kind: used[used.length - 1], want: v };
    });
  }

  function makeOrder(g, force) {
    const lv = levelAt(g.lv), has = k => force === k || (!force && lv[k] && g.rng() < lv[k]);
    const type = force && force !== 'move' && force !== 'ratio' ? force : ['pit', 'berry', 'three', 'cover'].find(has);
    let goals = [1, 1], order;
    for (let tries = 0; tries < 60; tries++) {
      goals = [1, 1];
      if (type === 'three') goals = g.lv > 7 && g.rng() < 0.4 ? [1, 2, 1] : [1, 1, 1];
      else if (type !== 'berry' && has('ratio')) goals = g.rng() < 0.3 && g.lv > 5 ? [1, 3] : [1, 2];
      if (goals.length === 2 && g.rng() < 0.5) goals.reverse();
      let kind = type === 'pit' ? 'avocado' : type === 'berry' ? 'cake' : null;
      if (!kind) kind = pick(g, Object.keys(FOODS).filter(k => FOODS[k].tier <= lv.foods && k !== g.lastFood));
      const food = makeFood(g, kind, { bitten: type !== 'berry' && type !== 'pit' && has('bite'), size: type === 'three' ? 1.08 : 1 });
      food.x = CFG.board.x; food.y = CFG.board.y;
      if (type === 'pit') food.pit = [between(g, -22, 22), between(g, 4, 48)];
      if (type === 'berry') {
        const n = g.lv > 6 ? pick(g, [4, 6]) : 4;
        for (let i = 0; food.berries.length < n && i < 200; i++) {
          const b = [between(g, -72, 72), between(g, -62, 62)];
          if (food.berries.every(o => Math.hypot(o[0] - b[0], o[1] - b[1]) > 38)) food.berries.push(b);
        }
      }
      order = { type: type || 'plain', food, goals, friends: friendsFor(g, goals), cuts: goals.length - 1 };
      const fair = ease(order);
      // 씨나 딸기가 있어도 칼이 들어갈 길은 넉넉해야 하고, 아무렇게나 잘라도 되면 싱겁다
      if (fair > 0.2 && (type !== 'berry' || fair < 0.8) && (type !== 'pit' || fair < 0.95 || goals[0] !== goals[1])) break;
    }
    g.lastFood = order.food.kind;
    order.move = type !== 'cover' && type !== 'three' && has('move') ? pick(g, ['spin', 'slide']) : null;
    order.dir = g.rng() < 0.5 ? -1 : 1;
    order.time = lv.time + (type === 'three' ? 2.5 : 0) + (type === 'berry' ? 2 : 0) + (type === 'cover' ? CFG.peek : 0);
    order.left = order.time;
    order.pieces = [piece(order.food, [])];
    order.lines = [];
    return order;
  }

  function createGame(rng = Math.random) {
    const g = {
      rng, time: 0, t: 0, phase: 'wait', order: null, result: null, rush: null, lastFood: null,
      score: 0, combo: 0, bestCombo: 0, perfects: 0, served: 0, lv: 1, lives: CFG.lives, over: false, events: [],
    };
    next(g);
    return g;
  }

  function next(g, force) {
    g.order = makeOrder(g, force);
    g.phase = 'enter'; g.t = 0; g.result = null;
    g.events.push({ type: 'order', kind: g.order.type, first: !!force, goals: g.order.goals });
  }

  const covered = g => g.phase === 'cut' && g.order.type === 'cover' && g.order.time - g.order.left > CFG.peek;

  /* ---------- 칼질 ---------- */
  // 끝에서 끝까지 이어지는 직선으로 자른다. 자른 결과: 'cut' | 'clang' | 'miss' | null(자를 때가 아님)
  function cut(g, x1, y1, x2, y2) {
    if (g.over || g.phase !== 'cut' || Math.hypot(x2 - x1, y2 - y1) < 1) return null;
    const o = g.order, f = o.food, l = { a: [x1, y1], b: [x2, y2] };
    const spans = o.pieces.map(q => reach(f, q, l)), long = Math.max(...spans);
    if (long < 14) { g.events.push({ type: 'swish' }); return 'miss'; }
    if (hitsPit(f, l)) {
      const [x, y] = toWorld(f, f.pit);
      o.left = Math.max(0.05, o.left - CFG.clang);
      g.events.push({ type: 'clang', x, y });
      return 'clang';
    }
    const i = spans.indexOf(long), two = split(f, o.pieces[i], l);
    const len = Math.hypot(x2 - x1, y2 - y1), n = [-(y2 - y1) / len, (x2 - x1) / len];
    two.forEach(p => {
      const s = Math.sign((p.cx + p.ox - x1) * n[0] + (p.cy + p.oy - y1) * n[1]) || 1;
      p.ox += n[0] * s * CFG.gap; p.oy += n[1] * s * CFG.gap;
    });
    o.pieces.splice(i, 1, ...two);
    o.lines.push(l);
    g.events.push({ type: 'cut', x1, y1, x2, y2, food: f.kind, last: o.pieces.length > o.cuts });
    if (o.pieces.length > o.cuts) judge(g);
    return 'cut';
  }

  function judge(g) {
    const o = g.order, lv = levelAt(g.lv), err = errorOf(o.pieces, o.goals), berries = berryOk(o.food, o.pieces);
    // 많이 원하는 친구부터 큰 조각을, 같은 몫이면 가까운 쪽 친구에게
    const order = o.pieces.slice().sort((a, b) => b.frac - a.frac);
    const even = o.goals.every(v => v === o.goals[0]);
    if (even) o.pieces.slice().sort((a, b) => a.cx + a.ox - b.cx - b.ox).forEach((p, i) => { p.who = i; });
    else o.goals.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, who], i) => { order[i].who = who; });
    const grade = !berries || err > lv.tol ? 'bad' : err <= CFG.perfect ? 'perfect' : err <= CFG.great ? 'great' : err <= CFG.good ? 'good' : 'ok';
    g.result = { err, grade, berries, points: 0, shares: o.goals.map((_, i) => o.pieces.find(p => p.who === i).frac * 100) };
    g.phase = 'judge'; g.t = 0;
  }

  function hurt(g) {
    g.combo = 0;
    g.lives--;
    if (g.lives <= 0) { g.over = true; g.events.push({ type: 'over' }); }
  }

  function verdict(g) {
    const r = g.result, o = g.order;
    r.shown = true;
    if (r.grade === 'bad') {
      g.events.push({ type: 'bad', err: r.err, berries: r.berries });
      hurt(g);
      return;
    }
    const nice = r.grade === 'perfect' || r.grade === 'great';
    g.combo = nice ? g.combo + 1 : 0;
    g.bestCombo = Math.max(g.bestCombo, g.combo);
    if (r.grade === 'perfect') g.perfects++;
    const times = 1 + CFG.comboBonus * Math.min(CFG.comboMax, Math.max(0, g.combo - 1));
    r.points = Math.round((CFG.points[r.grade] + CFG.speed * o.left / o.time) * times / 10) * 10;
    g.score += r.points;
    g.served++;
    g.events.push({ type: 'share', grade: r.grade, err: r.err, points: r.points, combo: g.combo });
    if (nice && g.combo % CFG.heal === 0 && g.lives < CFG.lives) { g.lives++; g.events.push({ type: 'heal' }); }
  }

  /* ---------- 간식 소나기: 레벨이 오를 때마다 쉬어 가는 보너스 ---------- */
  function startRush(g) {
    g.phase = 'rush'; g.t = 0;
    const R = CFG.rush, pool = Object.keys(FOODS).filter(k => FOODS[k].tier <= Math.max(2, levelAt(g.lv).foods));
    g.rush = { items: [], hits: 0, pen: null, done: false };
    for (let i = 0; i < R.n; i++) {
      const food = makeFood(g, pick(g, pool), { size: R.scale });
      const x = between(g, 110, 370), to = between(g, 150, 330), top = between(g, 290, 350), vy = -Math.sqrt(2 * R.gravity * (720 - top));
      food.x = x; food.y = 720;
      g.rush.items.push({ food, at: 0.7 + i * R.gap, x0: x, vx: (to - x) / (-vy / R.gravity), vy, vr: between(g, -1.6, 1.6), rot0: food.rot, state: 'wait', enter: null, pieces: null });
    }
    g.events.push({ type: 'rush' });
  }

  function rushCut(g, it, a, b) {
    const R = CFG.rush, f = it.food, l = { a: toWorld(f, a), b: toWorld(f, b) };
    const len = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
    it.enter = null;
    if (len < 8) return false;
    const pieces = split(f, piece(f, []), l);
    if (Math.min(...pieces.map(p => p.frac)) < R.graze) return false; // 스친 건 봐준다
    const err = errorOf(pieces, [1, 1]), grade = err <= R.perfect ? 'perfect' : err <= R.great ? 'great' : err <= R.good ? 'good' : 'ok';
    const n = [-(l.b[1] - l.a[1]) / len, (l.b[0] - l.a[0]) / len];
    pieces.forEach(p => { p.dir = (Math.sign((p.cx - l.a[0]) * n[0] + (p.cy - l.a[1]) * n[1]) || 1); p.nx = n[0] * p.dir; p.ny = n[1] * p.dir; });
    Object.assign(it, { pieces, state: 'cut', cutAt: g.t });
    const points = R.points[grade];
    g.score += points;
    if (grade !== 'ok') g.rush.hits++;
    g.events.push({ type: 'slice', grade, err, points, x: f.x, y: f.y, hits: g.rush.hits, food: f.kind, x1: l.a[0], y1: l.a[1], x2: l.b[0], y2: l.b[1] });
    if (g.rush.hits === R.n) { g.score += R.all; g.events.push({ type: 'all', points: R.all }); }
    return true;
  }

  // 손가락이 (x, y)로 움직였다. 간식 한쪽으로 들어가 반대쪽으로 나가는 순간 잘린다
  function swipe(g, x, y) {
    if (g.phase !== 'rush') return;
    const pen = g.rush.pen;
    g.rush.pen = [x, y];
    for (const it of g.rush.items) {
      if (it.state !== 'fly') continue;
      const f = it.food, to = toLocal(f, [x, y]);
      if (!pen) { it.enter = inside(f.poly, ...to) ? to : null; continue; }
      // 앞 위치는 그때의 간식 기준이 아니라 지금 기준이어도 짧은 순간이라 괜찮다
      const from = toLocal(f, pen), hits = [];
      for (let i = 0, j = f.poly.length - 1; i < f.poly.length; j = i++) {
        const t = cross(from, to, f.poly[j], f.poly[i]);
        if (t != null) hits.push(t);
      }
      hits.sort((p, q) => p - q);
      const isIn = inside(f.poly, ...to);
      if (it.enter) {
        if (!isIn) rushCut(g, it, it.enter, hits.length ? mix(from, to, hits[hits.length - 1]) : to);
      } else if (hits.length > 1 && !isIn) rushCut(g, it, mix(from, to, hits[0]), mix(from, to, hits[hits.length - 1]));
      else if (isIn) it.enter = hits.length ? mix(from, to, hits[0]) : to;
    }
  }
  function lift(g) { if (g.rush) { g.rush.pen = null; g.rush.items.forEach(it => { it.enter = null; }); } }

  function cross(p, q, a, b) {
    const rx = q[0] - p[0], ry = q[1] - p[1], sx = b[0] - a[0], sy = b[1] - a[1], d = rx * sy - ry * sx;
    if (!d) return null;
    const t = ((a[0] - p[0]) * sy - (a[1] - p[1]) * sx) / d, u = ((a[0] - p[0]) * ry - (a[1] - p[1]) * rx) / d;
    return t >= 0 && t <= 1 && u >= 0 && u < 1 ? t : null;
  }

  // 키보드: 칼 자리를 지나는 간식을 한꺼번에 자른다
  function chop(g, x1, y1, x2, y2) {
    if (g.phase !== 'rush') return false;
    let any = false;
    for (const it of g.rush.items) {
      if (it.state !== 'fly') continue;
      const spans = chords(it.food.poly, localLine(it.food, { a: [x1, y1], b: [x2, y2] }));
      if (spans.length && rushCut(g, it, spans[0][0], spans[spans.length - 1][1])) any = true;
    }
    if (!any) g.events.push({ type: 'swish' });
    return any;
  }

  function stepRush(g) {
    const R = CFG.rush;
    let left = 0;
    for (const it of g.rush.items) {
      const t = g.t - it.at, f = it.food;
      if (it.state === 'gone') continue;
      if (it.state === 'wait' && t >= 0) { it.state = 'fly'; g.events.push({ type: 'toss', x: it.x0 }); }
      left++;
      if (it.state === 'fly') {
        f.x = it.x0 + it.vx * t;
        f.y = 720 + it.vy * t + R.gravity * t * t / 2;
        f.rot = it.rot0 + it.vr * t;
        if (t > 0.5 && f.y > 730) { it.state = 'gone'; it.enter = null; }
      } else if (it.state === 'cut' && g.t - it.cutAt > 0.9) it.state = 'gone';
    }
    if (!left) { g.rush = null; next(g, levelAt(g.lv).first); }
  }

  /* ---------- 시간 ---------- */
  function step(g, dt) {
    if (g.over) return;
    g.time += dt; g.t += dt;
    const o = g.order;
    if (g.phase === 'enter' && g.t >= CFG.enter) { g.phase = 'cut'; g.t = 0; }
    else if (g.phase === 'cut') {
      const was = o.left;
      o.left -= dt;
      if (!o.lines.length) {
        if (o.move === 'spin') o.food.rot += CFG.spin * o.dir * dt;
        if (o.move === 'slide') o.food.x = CFG.board.x + Math.sin(g.t * CFG.slide.f) * CFG.slide.w * o.dir;
        if (o.move) o.pieces = [piece(o.food, [])];
      }
      if (o.type === 'cover' && o.time - was <= CFG.peek && covered(g)) g.events.push({ type: 'cover' });
      for (const s of [3, 2, 1]) if (was > s && o.left <= s) g.events.push({ type: 'tick', s });
      if (o.left <= 0) {
        g.phase = 'judge'; g.t = 0;
        g.result = { err: 100, grade: 'late', shown: true, points: 0, shares: [] };
        g.events.push({ type: 'late' });
        hurt(g);
      }
    } else if (g.phase === 'judge') {
      if (!g.result.shown && g.t >= CFG.verdict) verdict(g);
      if (!g.over && g.t >= CFG.judge) {
        if (g.served >= levelAt(g.lv + 1).at) {
          g.lv++;
          g.events.push({ type: 'level', lv: g.lv });
          startRush(g);
        } else next(g);
      }
    } else if (g.phase === 'rush') stepRush(g);
  }

  // 자동 플레이: 오차 share(비율)만큼 빗나가게 자른다. 타이틀 배경과 테스트에서 쓴다
  function aim(g, miss = () => 0) {
    const o = g.order, f = o.food, sum = o.goals.reduce((a, b) => a + b, 0), clampShare = v => Math.max(0.06, Math.min(0.94, v));
    if (o.goals.length > 2) {
      const big = o.pieces.slice().sort((a, b) => b.frac - a.frac)[0], first = o.pieces.length === 1;
      const ang = first ? g.rng() * Math.PI : Math.atan2(o.lines[0].b[1] - o.lines[0].a[1], o.lines[0].b[0] - o.lines[0].a[0]);
      const goals = o.goals.slice().sort((a, b) => a - b), share = first ? goals[0] / sum : goals[1] / (sum - goals[0]);
      return lineFor(f, ang, clampShare(share + miss()), big);
    }
    const from = g.rng() * Math.PI;
    let l = null;
    for (let i = 0; i < 36; i++) {
      l = lineFor(f, from + i / 36 * Math.PI, clampShare(o.goals[0] / sum + miss()));
      if (!hitsPit(f, l) && berryOk(f, split(f, piece(f, []), l))) break;
    }
    return l;
  }

  const api = { CFG, FOODS, levelAt, createGame, step, cut, swipe, lift, chop, aim, covered, makeOrder, makeFood, next, startRush,
    area, clip, chords, inside, bite, piece, split, errorOf, berryOk, hitsPit, lineFor, ease, toWorld, toLocal, localLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
