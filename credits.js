// 엔딩 크레딧. 게임 목록과 그림은 site.js의 GAMES, GONE을 그대로 쓴다
(function () {
  'use strict';

  const { GAMES, GONE } = window.DANGGAM;

  // 배역 이름. 없으면 게임 이름이 나온다
  const ROLES = {
    'takoyaki': '타코야끼와 손님들', 'mochi-duel': '말랑이, 왕푸딩', 'cat-box': '냥이들', 'chick-rescue': '병아리 소방대',
    'half-half': '곰, 토끼', 'monkey-swing': '원숭이와 아기들', 'train-home': '기차 승객들', 'snail-shield': '달팽이',
    'plate-bear': '접시 곰', 'ghost-post': '유령 배달부', 'flower-walk': '산책 강아지', 'octo-drum': '문어 드러머',
    'acorn-guard': '도토리 지킴이들', 'jump-rope': '줄넘기 친구들', 'cactus-duel': '선인장 총잡이', 'tug-tug': '줄다리기 선수들',
    'penguin-huddle': '펭귄들', 'dream-sheep': '꿈나라 양', 'band-shotgun': '토끼와 밴드',
    'puppy-snack': '시치미 강아지', 'hamster-shot': '볼 빵빵 햄스터', 'cup-chick': '컵 속 병아리',
  };

  // 맨 아래 객석. [게임 폴더, 그리기(D, x, y, t, 신남)]. y는 화면 바닥, 높이 120 기준
  const SEATS = [
    ['half-half', (D, x, y, t, joy) => D.friend(x, y - 48, 'bear', { mood: joy ? 'joy' : 'wait', t, size: 0.8 })],
    ['octo-drum', (D, x, y, t, joy) => D.octopus(x, y - 38, { size: 0.68, mood: joy ? 'joy' : 'idle', t, reach: 54 })],
    ['half-half', (D, x, y, t, joy) => D.friend(x, y - 44, 'rabbit', { mood: joy ? 'joy' : 'wait', t, size: 0.72 })],
    ['cat-box', (D, x, y, t, joy) => D.piece({ type: 'cat', kind: 0 }, x, y - 36, 74, { mood: joy ? 'joy' : 'idle' })],
    ['plate-bear', (D, x, y, t, joy) => D.face(x, y - 36, 'pig', { size: 1.1, mood: joy ? 'joy' : 'idle', t })],
    ['plate-bear', (D, x, y, t, joy) => D.face(x, y - 36, 'frog', { size: 1.1, mood: joy ? 'joy' : 'idle', t })],
  ];

  const SPEED = 62;      // 1초에 올라가는 px
  const REST = 2.5;      // 손으로 넘긴 뒤 다시 올라가기까지(초)
  const COOKIE_AT = 4;   // 끝에 닿고 왕푸딩이 나오기까지(초)

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = id => document.getElementById(id);
  const draws = {};

  function make(tag, parent, str) {
    const el = parent.appendChild(document.createElement(tag));
    if (str) el.textContent = str;
    return el;
  }

  const addCast = listId => game => {
    const link = make('a', make('li', $(listId)));
    link.href = game.dir + '/index.html';
    const canvas = make('canvas', link);
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.background = game.bg;
    make('strong', link, ROLES[game.dir] || game.name);
    if (ROLES[game.dir]) make('span', link, game.name);
    const card = { game, canvas, seen: true, on: false, bad: false };
    ['pointerenter', 'focus'].forEach(type => link.addEventListener(type, () => { card.on = true; }));
    ['pointerleave', 'pointercancel', 'blur'].forEach(type => link.addEventListener(type, () => { card.on = false; }));
    return card;
  };
  const cards = [...GAMES.map(addCast('cast')), ...GONE.map(addCast('gone'))];
  $('made').textContent = GAMES.length + GONE.length;
  $('alive').textContent = GAMES.length;
  $('dead').textContent = GONE.length;

  // 캔버스를 화면 크기에 맞추고 비운다. scale은 그림 1칸의 실제 픽셀 수
  function open(canvas, unit) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const c = canvas.getContext('2d'), scale = unit(w, h);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.lineCap = c.lineJoin = 'round';
    return { c, scale, w: w / scale };
  }

  function paintCard(card, t) {
    const D = draws[card.game.dir];
    if (!D || card.bad) return;
    const { c, scale } = open(card.canvas, w => w / 300);
    c.save();
    try { card.game.art(D, c, t, card.on, scale); } catch (e) { console.error(card.game.dir, e); card.bad = true; }
    c.restore();
  }

  // 끝나면 관객은 내려가고 왕푸딩이 올라온다
  let show = 0;
  const badSeats = new Set();
  function paintSeats(t) {
    const { c, scale, w } = open($('seats'), (_, h) => h / 120);
    const n = Math.min(SEATS.length, Math.max(3, Math.floor(w / 100)));
    const leave = Math.min(1, show * 2), rise = Math.max(0, show * 2 - 1);
    if (leave < 1) SEATS.slice(0, n).forEach(([dir, draw], i) => {
      const D = draws[dir];
      if (!D || badSeats.has(i)) return;
      const hop = calm ? 0 : Math.max(0, Math.sin(t * 2.2 + i * 1.7)) * 6;
      c.save();
      try { D.begin(c, t, scale); draw(D, w * (i + 0.5) / n, 120 - hop + leave * 130, t, atEnd); } catch (e) { console.error(dir, e); badSeats.add(i); }
      c.restore();
    });
    const M = draws['mochi-duel'];
    if (M && rise > 0) {
      c.save();
      M.begin(c, t);
      M.bossFace(c, w / 2, 72 + (1 - rise) * 130 + (calm ? 0 : Math.sin(t * 3) * 2), 46, 'smug');
      c.restore();
    }
  }

  let playing = !calm, pos = window.scrollY, rest = 1.5, atEnd = false, endFor = 0, last = 0;
  const label = () => { $('roll').textContent = playing ? '멈추기' : '올리기'; };
  label();
  $('roll').hidden = calm;

  const touch = () => { rest = REST; };
  ['wheel', 'touchstart', 'touchmove', 'pointerdown', 'keydown'].forEach(type => window.addEventListener(type, touch, { passive: true }));
  $('cast').addEventListener('focusin', touch);
  $('gone').addEventListener('focusin', touch);
  $('roll').addEventListener('click', () => { playing = !playing; if (playing) rest = 0; label(); });
  $('again').addEventListener('click', () => { window.scrollTo(0, 0); rest = 1.5; playing = !calm; label(); });

  function step(dt) {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    // 스크롤 막대를 끌거나 관성으로 움직이는 중이면 기다린다
    if (Math.abs(window.scrollY - pos) > 2) { pos = window.scrollY; if (rest > 0 || playing) rest = Math.max(rest, REST); }
    if (rest > 0) { rest -= dt; pos = window.scrollY; }
    else if (playing && pos < max) { pos = Math.min(max, pos + SPEED * dt); window.scrollTo(0, pos); }

    atEnd = window.scrollY >= max - 3;
    endFor = atEnd ? endFor + dt : 0;
    const out = endFor > COOKIE_AT;
    show = calm ? +out : Math.max(0, Math.min(1, show + (out ? dt : -dt * 2)));
    const said = show === 1;
    if ($('cookie').classList.contains('on') !== said) {
      $('cookie').classList.toggle('on', said);
      $('cookie').textContent = said ? '아직도 안 갔어?' : '';
    }
  }

  function frame(ms) {
    const dt = Math.min(0.5, (ms - last) / 1000), t = calm ? 0.3 : ms / 1000;
    last = ms;
    step(dt);
    cards.forEach(card => { if (card.seen) paintCard(card, t); });
    paintSeats(t);
    requestAnimationFrame(frame);
  }

  if ('IntersectionObserver' in window) {
    const watch = new IntersectionObserver(entries => entries.forEach(e => {
      cards.find(card => card.canvas === e.target).seen = e.isIntersecting;
    }));
    cards.forEach(card => watch.observe(card.canvas));
  }

  // 게임마다 window.Draw를 덮어쓰므로, 차례로 읽으면서 바로 챙겨 둔다
  (async () => {
    for (const { game } of cards) {
      await new Promise(done => {
        const s = document.createElement('script');
        s.src = game.dir + '/js/draw.js';
        s.onload = () => { draws[game.dir] = window.Draw; done(); };
        s.onerror = done;
        document.body.appendChild(s);
      });
    }
  })();

  requestAnimationFrame(frame);
})();
