// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const L = require('../js/logic.js');
const { CFG } = L;
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
const DT = 1 / 60;

// 겨눌 만한 곳: 자리, 자리 사이, 난입 관객
const SPOTS = L.SEATS.map(s => [s.x, s.y]);
L.SEATS.forEach((a, i) => L.NEAR[i].forEach(j => { if (j > i) SPOTS.push([(a.x + L.SEATS[j].x) / 2, (a.y + L.SEATS[j].y) / 2]); }));
L.SEATS.forEach(s => { for (const [a, b] of [[-48, 0], [48, 0], [0, -48]]) SPOTS.push([s.x + a, s.y + b]); }); // 멤버를 피해 비켜 겨누기
function pick(g, careful) {
  if (!g.runs.length && !L.bads(g).length) return null;
  let best = null, top = -9;
  for (const [x, y] of SPOTS.concat(g.runs.map(r => [r.x, r.y]))) {
    const h = L.aimAt(g, x, y); if (careful && (h.member || h.fans.length)) continue;
    const late = h.seats.filter(s => s.t / s.max > 0.7).length + h.runs.length * 2;
    const got = h.seats.concat(h.runs), far = Math.max(0, ...got.map(q => Math.hypot(q.x - x, q.y - y)));
    const fan = g.seats.some(q => !q.kind && !q.out && Math.hypot(q.x - x, q.y - y) < 34);
    if (!got.length) continue;
    const v = h.seats.length + h.runs.length * 2 + late * 0.5 - far / 160 - (fan ? 0.8 : 0); // 불량 관객들 한가운데를, 착한 관객은 피해서
    if (v > top) { top = v; best = { x, y, n: h.seats.length + h.runs.length, late }; }
  }
  return best;
}
// 뭉치길 안 기다리고 먼저 나온 것부터 쏘기
function oldest(g) {
  const all = g.runs.map(r => ({ x: r.x, y: r.y, k: 2 })).concat(L.bads(g).map(s => ({ x: s.x, y: s.y, k: s.t / s.max })));
  return all.filter(p => !L.blocker(g, p.x, p.y)).sort((a, b) => b.k - a.k)[0] || null;
}
// react: 보고 나서 쏘기까지, wobble: 손 떨림, wait: 뭉칠 때까지 기다리는 정도, keys: 조준점이 움직이는 빠르기, careless: 멤버를 안 살피는 비율
function play(seed, o, secs = 900) {
  const r = seeded(seed), g = L.createGame(seeded(seed + 555)), st = { member: 0, fresh: 0, fan: 0, shots: 0 };
  let plan = null, at = 0, look = 0, cur = { x: 240, y: 222 };
  while (!g.over && g.time < secs) {
    if (g.phase === 'song' && !o.idle) {
      if (o.spam) { if (g.cool <= 0 && !g.reload) L.shoot(g, 30 + r() * 420, 130 + r() * 360); }
      else if (!plan) {
        if (g.time >= look) {
        look = g.time + 0.1; // 사람처럼 0.1초마다 살핀다
        const p = o.first ? oldest(g) : pick(g, r() >= (o.careless || 0));
        if (p && !g.reload && (!o.wait || p.n >= o.wait || p.late || g.solo > 0)) { plan = { x: p.x + (r() - 0.5) * 2 * o.wobble, y: p.y + (r() - 0.5) * 2 * o.wobble }; at = g.time + (g.solo > 0 ? 0.6 : 1) * o.react * (0.8 + r() * 0.4) + (o.keys ? Math.hypot(p.x - cur.x, p.y - cur.y) / o.keys : 0); }
        }
      } else if (g.time >= at) {
        if (!g.reload && g.cool <= 0) { st.shots++; const m = L.blocker(g, plan.x, plan.y); if (m && !inside(L.where(m, 0.3), plan)) { st.fresh++; st[m.id] = (st[m.id] || 0) + 1; } L.shoot(g, plan.x, plan.y); cur = plan; }
        plan = null;
      }
    }
    for (const e of g.events) { if (e.type === 'member') { st.member++; } if (e.type === 'fan') st.fan++; }
    g.events.length = 0;
    L.step(g, DT);
  }
  return Object.assign(g, { st });
}
const BOTS = {
  가만히: { idle: true }, 난사: { spam: true },
  보이는대로: { react: 0.42, wobble: 14, first: true }, 모아서: { react: 0.42, wobble: 14, wait: 3 },
  서툼: { react: 0.85, wobble: 26, careless: 0.35 }, 보통: { react: 0.55, wobble: 16, careless: 0.12, wait: 2 },
  고수: { react: 0.33, wobble: 8, careless: 0.02, wait: 3 }, 키보드: { react: 0.4, wobble: 12, careless: 0.08, wait: 2, keys: 520 },
};
const GAMES = 24, LIMIT = 720;
const inside = (b, p) => ((p.x - b.x) / (b.rx + CFG.ring)) ** 2 + ((p.y - b.y) / (b.ry + CFG.ring)) ** 2 < 1;
function measure(k) {
  const all = Array.from({ length: GAMES }, (_, i) => play(i * 17 + 3, BOTS[k], LIMIT)), mid = f => median(all.map(f));
  return { 점수: mid(g => g.score), 곡: mid(g => g.lv), 초: Math.round(mid(g => g.time)), 한방: mid(g => g.big), 연속: mid(g => g.best), 쏨: mid(g => g.st.shots), 멤버: mid(g => g.st.member), 멤버합: all.reduce((n, g) => n + g.st.member, 0), 갑자기: all.reduce((n, g) => n + g.st.fresh, 0), 누구: ['guitar', 'vocal', 'bass'].map(id => all.reduce((n, g) => n + (g.st[id] || 0), 0)).join('/'), 관객: mid(g => g.st.fan), 끝남: all.filter(g => g.over).length };
}

// 봇마다 따로 돌려서 빨리 끝낸다
if (!isMainThread) parentPort.postMessage(measure(workerData));
else test('살피고 모아서 쏠수록 오래, 높이 간다', async () => {
  const R = {}, left = Object.keys(BOTS);
  const work = async () => { while (left.length) { const k = left.shift(); R[k] = await new Promise((ok, no) => new Worker(__filename, { workerData: k }).once('message', ok).once('error', no)); } };
  await Promise.all([work(), work(), work(), work()]);
  if (process.env.SHOW) for (const k in BOTS) console.log(k, JSON.stringify(R[k]));
  assert.equal(R.가만히.점수, 0);
  assert.ok(R.가만히.초 < 60 && R.난사.초 < 60);
  assert.ok(R.난사.점수 < R.서툼.점수);
  assert.ok(R.모아서.점수 > R.보이는대로.점수, '모아서 쏘는 쪽이 낫다');
  assert.ok(R.서툼.초 > 60 && R.서툼.점수 < R.보통.점수 && R.보통.점수 < R.고수.점수);
  for (const k of ['보통', '고수', '키보드']) assert.ok(R[k].갑자기 < R[k].멤버합 * 0.25, k + ': 갑자기 끼어든 멤버를 맞히는 일은 드물다');
  assert.ok(R.고수.초 < LIMIT && R.키보드.점수 > R.서툼.점수);
});
