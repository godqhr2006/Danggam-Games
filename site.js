// 메인 사이트. 새 게임은 GAMES에 한 칸만 추가하면 카드가 생긴다.
(function () {
  'use strict';

  // dir: 폴더, tags: 해시태그 3개(# 없이. 장르나 조작을 앞에), best: 최고 기록 localStorage 키(없으면 생략), unit: 기록 단위
  // art(D, c, t, on): 300 × 190 그림. D는 그 게임 js/draw.js의 Draw, on은 카드를 가리키는 중
  const GAMES = [
    {
      dir: 'takoyaki', name: '뒤집어! 타코야끼', line: '타기 전에 뒤집고, 반짝일 때 꺼내요.',
      tags: ['요리', '타이밍', '손님맞이'],
      best: 'takoyaki-best', unit: '원', bg: '#ffd9a0',
      art(D, c, t, on) {
        D.begin(c, t);
        D.customer(150, 78, 44, 0, 1, { mood: on ? 'joy' : 'want', chomp: 0 });
        D.box(-10, 142, 320, 70, 4, '#e8705a', 4);
        [60, 105, 150, 195, 240].forEach((x, i) =>
          D.ball(x, 146 - (on ? Math.abs(Math.sin(t * 7 + i)) * 12 : 0), 20, i % 2 === 0, true, i + 2));
      },
    },
    {
      dir: 'mochi-duel', name: '말랑이 vs 왕푸딩', line: '구르고, 막고, 이쑤시개로 콕!',
      tags: ['액션', '보스전', '피하기'],
      bg: '#ffe7b8',
      art(D, c, t, on) {
        D.begin(c, t);
        D.bossFace(c, 226, 84 + Math.sin(t * 3) * 3, 66, on ? 'angry' : 'smug');
        D.hero(104, 176, 0.56, { action: 'idle', t: 0, dir: 1, mood: 'determined', time: on ? t * 3 : t });
      },
    },
    {
      dir: 'cat-box', name: '기울여! 냥이 상자', line: '상자를 기울여 같은 냥이 셋을 붙여요.',
      tags: ['퍼즐', '짝맞추기', '고양이'],
      best: 'cat-box-best', unit: '점', bg: '#cdeedd',
      art(D, c, t, on, scale) {
        D.begin(c, t, scale);
        const tilt = Math.sin(t * (on ? 5 : 1.6)) * (on ? 0.12 : 0.05);
        c.translate(150, 104);
        c.rotate(tilt);
        D.roundBox(-126, -72, 252, 148, 14, '#f8dfb5', 6);
        [[0, -78, 30], [1, 0, 30], [2, 78, 30], [3, -40, -34], [4, 40, -34]].forEach(([kind, x, y]) =>
          D.piece({ type: 'cat', kind }, x + tilt * 60, y, 76, { mood: on ? 'joy' : 'idle' }));
      },
    },
    {
      dir: 'chick-rescue', name: '병아리 소방대', line: '이불로 통통 튕겨서 둥지까지!',
      tags: ['액션', '받아내기', '병아리'],
      best: 'chick-rescue-best', unit: '점', bg: '#cfeaf8',
      art(D, c, t, on) {
        D.begin(c, t);
        D.oval(150, 236, 260, 72, '#a9d67f', 4);
        const beat = t * (on ? 1.5 : 0.8), k = beat % 1, up = 4 * k * (1 - k);
        D.blanket(150, 146, 66, { dip: Math.max(0, 0.18 - Math.min(k, 1 - k)) * 70, mood: on ? 'joy' : 'idle', t });
        D.chick(150, 118 - up * 72, { mood: on || k < 0.5 ? 'joy' : 'fall', size: 1.35, flap: Math.sin(t * 24) });
        D.chick(48, 62 + Math.sin(t * 2) * 5, { kind: 'fluff', mood: on ? 'joy' : 'idle', size: 1.1, rot: -0.15, flap: Math.sin(t * 12) });
        D.chick(252, 66 + Math.sin(t * 2 + 2) * 5, { kind: 'heavy', mood: on ? 'joy' : 'idle', rot: 0.12, flap: Math.sin(t * 20) });
      },
    },
    {
      dir: 'half-half', name: '싹둑! 반반 간식', line: '싸우지 않게 똑같이 싹둑!',
      tags: ['자르기', '눈대중', '간식'],
      best: 'half-half-best', unit: '점', bg: '#d8f0e2',
      art(D, c, t, on) {
        D.begin(c, t);
        D.friend(62, 74 - (on ? Math.abs(Math.sin(t * 8)) * 9 : 0), 'bear', { mood: on ? 'joy' : 'want', t, look: 0.8 });
        D.friend(238, 78 - (on ? Math.abs(Math.sin(t * 8 + 1)) * 9 : 0), 'rabbit', { mood: on ? 'joy' : 'want', t, look: -0.8 });
        D.roundBox(-10, 142, 320, 70, 4, '#f7dcae', 4);
        const poly = Array.from({ length: 48 }, (_, i) => [Math.cos(i / 24 * Math.PI) * 112, Math.sin(i / 24 * Math.PI) * 90]);
        const f = { kind: 'melon', poly, hole: null, berries: [], m: [0.62, 0, 0, 0.62], x: 150, y: 118, rot: -0.2 };
        const l = { a: [10, -100], b: [-10, 100] }, gap = on ? 15 + Math.sin(t * 8) * 3 : 5 + Math.sin(t * 2) * 2;
        for (const s of [1, -1]) D.food(f, { planes: [{ l, s }], open: true, dx: -s * gap });
      },
    },
    {
      dir: 'monkey-swing', name: '대롱대롱 원숭이', line: '아기들을 꼬리에 줄줄이 매달고 휙!',
      tags: ['액션', '타이밍', '원숭이'],
      best: 'monkey-swing-best', unit: '점', bg: '#c9eef7',
      art(D, c, t, on) {
        D.begin(c, t);
        const a = Math.sin(t * (on ? 3.4 : 1.7)) * (on ? 0.5 : 0.28), x = 140 + Math.sin(a) * 74, y = -24 + Math.cos(a) * 74, mood = on ? 'joy' : 'happy';
        [30, 270].forEach(q => D.oval(q, 214, 110, 80, '#b4e2c4', 0));
        D.vine(140, -24, x, y, 74, { held: true, t });
        const lag = i => Math.sin(t * (on ? 3.4 : 1.7) - i * 0.45) * (on ? 0.6 : 0.34);
        let bx = x + 6, by = y + 62;
        const P = [0, 1, 2, 3].map(i => { bx += Math.sin(-lag(i)) * 20 + 12; by += Math.cos(lag(i)) * 13 + 2; return [bx, by, i]; });
        P.reverse().forEach(([px, py, i]) => D.baby(px, py, i, { mood, t: t + i, rot: -0.7, size: 1.1 }));
        D.monkey(x, y, { rot: -a * 0.8, mood, t, wave: on ? 1 : 0.4, size: 1.2 });
        D.balloonBaby(48, 112, 2, t); D.banana(252, 62, t, 1.3);
      },
    },
    {
      dir: 'train-home', name: '칙칙폭폭! 집에 가자', line: '갈림길을 철컥! 모두 제집으로.',
      tags: ['순발력', '길바꾸기', '기차'],
      best: 'train-home-best', unit: '점', bg: '#cdeaa9',
      art(D, c, t, on) {
        D.begin(c, t);
        const go = (t * (on ? 90 : 38)) % 420 - 60;
        D.rails([{ pts: [[-20, 150], [320, 150]], ties: 14 }]);
        D.house(62, 78, 'frog', { size: 1.15, mood: on ? 'joy' : 'idle', hop: on ? Math.abs(Math.sin(t * 8)) * 8 : 0, t });
        D.house(150, 72, 'chick', { size: 1.15, mood: on ? 'joy' : 'idle', hop: on ? Math.abs(Math.sin(t * 8 + 1)) * 8 : 0, t });
        D.house(238, 78, 'penguin', { size: 1.15, mood: on ? 'joy' : 'idle', hop: on ? Math.abs(Math.sin(t * 8 + 2)) * 8 : 0, t });
        ['rabbit', 'pig', 'bear'].forEach((k, i) => D.car((go + 420 - i * 62) % 420 - 60, 148, 0, k, { mood: on ? 'joy' : 'idle', t: t + i, size: 1.12 }));
      },
    },
    {
      dir: 'snail-shield', name: '빙글! 달팽이 방패', line: '날아온 도토리를 되돌려 주자!',
      tags: ['액션', '막기', '반격'],
      best: 'snail-shield-best', unit: '점', bg: '#d6edc0',
      art(D, c, t, on) {
        D.begin(c, t);
        D.oval(150, 128, 92, 76, '#e6c69e', 4);
        const k = (t * (on ? 1.5 : 0.7)) % 2, out = k > 1, q = out ? k - 1 : 1 - k, a = -0.62;
        D.snail(150, 128, { mood: on ? 'joy' : 'idle', look: a, t, size: 1.2 });
        D.shield(150, 126, a, 0.6, 60, { bang: out ? Math.max(0, 1 - q * 5) : 0, t });
        D.foe(256, 48, 'squirrel', { mood: out && q > 0.7 ? 'dizzy' : 'idle', t, look: -1 });
        D.bush(256, 48, t, 1);
        D.foe(44, 62, 'monkey', { mood: on ? 'wow' : 'idle', t: t + 2, look: 1 });
        D.bush(44, 62, t + 1, 1);
        D.item('acorn', 205 + q * 44, 86 - q * 42, { rot: t * 8 });
      },
    },
    {
      dir: 'plate-bear', name: '아슬아슬! 접시 곰', line: '높이높이 쌓아서 안 쏟고 나르기.',
      tags: ['균형잡기', '배달', '곰'],
      best: 'plate-bear-best', unit: '점', bg: '#ffe2bd',
      art(D, c, t, on) {
        D.begin(c, t);
        c.fillStyle = '#e3b17c'; c.fillRect(0, 162, 300, 40);
        D.stroke([[0, 162], [300, 162]], 4);
        const w = Math.sin(t * (on ? 5 : 2)) * (on ? 0.2 : 0.09), x = 150 + Math.sin(t * (on ? 2.5 : 1)) * 12;
        D.face(46, 140, 'pig', { size: 0.85, mood: on ? 'joy' : 'idle', t }); D.face(254, 142, 'frog', { size: 0.85, mood: on ? 'joy' : 'idle', t });
        D.bear(x, 180, 98, { mood: on ? 'wow' : 'joy', t, tilt: w * 0.2, run: 0.6, step: t * 6 });
        ['pancake', 'cake', 'burger', 'pudding'].forEach((food, i) => D.dish(x + Math.sin(w) * i * i * 5, 78 - i * 17, { food, hue: i, gold: i === 3 && on }, w * i * 0.4));
      },
    },
    {
      dir: 'ghost-post', name: '둥실! 유령 택배', line: '문 그림을 보고 왼쪽, 오른쪽 휙휙!',
      tags: ['순발력', '분류하기', '유령'],
      best: 'ghost-post-best', unit: '점', bg: '#d6caf5',
      art(D, c, t, on) {
        D.begin(c, t);
        const mood = on ? 'joy' : 'idle', b = Math.sin(t * (on ? 6 : 2));
        D.rule(48, 44, { key: 'color', v: 0 }, 0.62); D.rule(252, 44, { key: 'mark', v: 1 }, 0.62);
        D.ghost(48, 128, { size: 0.95, mood, t, look: 0.6, arms: on ? 1 : 0, tint: '#ffe3ec' });
        D.ghost(252, 128, { size: 0.95, mood, t: t + 1, look: -0.6, arms: on ? 1 : 0, tint: '#e3f4ff' });
        D.parcel(150, 146, { color: 1, shape: 0, mark: 1 }, { size: 1.15, rot: b * 0.06 });
        D.parcel(150 + b * 3, 84, { color: 0, shape: 1, mark: 0 }, { size: 0.95, rot: -b * 0.09 });
        D.parcel(150 + b * 6, 34, { color: 2, shape: 2, mark: 2 }, { size: 0.72, rot: b * 0.14 });
      },
    },
    {
      dir: 'flower-walk', name: '총총! 꽃길 산책', line: '모든 칸을 한 번씩만 밟아 꽃피우기.',
      tags: ['퍼즐', '한붓그리기', '강아지'],
      best: 'flower-walk-best', unit: '점', bg: '#c3e59a',
      art(D, c, t, on) {
        D.begin(c, t);
        const path = [[0, 1], [0, 0], [1, 0], [2, 0], [2, 1], [3, 1], [3, 0], [4, 0], [4, 1]], at = ([x, y]) => [46 + x * 52, 72 + y * 52];
        const n = on ? Math.floor(t * 7) % 14 : 6, k = Math.min(n, path.length - 1);
        path.forEach((p, i) => { const [x, y] = at(p); D.plot(x, y, 52, i <= k); if (i > k) D.sprout(x, y, 52); });
        D.bush(...at([1, 1]), 52, 5);
        D.stroke(path.slice(0, k + 1).concat([path[k]]).map(at), 9, 'rgba(255,253,240,.85)');
        path.slice(0, k).forEach((p, i) => D.flower(...at(p), 52, i, 1, t));
        const [x, y] = at(path[k]);
        D.dog(x, y - 4, { size: 0.82, t, mood: on ? 'joy' : 'idle', hop: on ? Math.abs(Math.sin(t * 11)) * 9 : 0 });
      },
    },
    {
      dir: 'octo-drum', name: '둥둥! 문어 드럼', line: '박자에 맞춰 둥둥! 친구들을 불러요.',
      tags: ['리듬', '음악', '문어'],
      best: 'octo-drum-best', unit: '점', bg: '#a5dff2',
      art(D, c, t, on) {
        D.begin(c, t);
        const b = t * (on ? 3.6 : 1.4), k = b % 1, side = Math.floor(b) % 2, q = Math.pow(1 - k, 3), arm = side ? [0, q] : [q, 0];
        D.fish(56, 20 + (side ? k : (k + 1) / 2) * 60, 'L', 1, 44); D.fish(244, 20 + (side ? (k + 1) / 2 : k) * 60, 'R', -1, 44);
        D.octopus(150, 110, { size: 0.95, mood: on ? 'joy' : 'idle', t, bob: q, arm, reach: 84 });
        D.drum(68, 122, 'L', arm[0]); D.drum(232, 122, 'R', arm[1]);
      },
    },
    {
      dir: 'acorn-guard', name: '살금살금! 도토리 도둑', line: '친구를 합쳐서 도토리를 지켜요.',
      tags: ['디펜스', '합치기', '뽑기'],
      best: 'acorn-guard-best', unit: '점', bg: '#b9dc9a',
      art(D, c, t, on) {
        D.begin(c, t);
        D.stroke([[-20, 142], [320, 142]], 58); D.stroke([[-20, 142], [320, 142]], 50, '#efd9a8');
        D.friend(66, 72, { kind: 'squirrel', tier: 2, look: 1 }, { t, act: on ? t * 2 % 0.7 : 9 });
        D.friend(150, 72, { kind: 'owl', tier: 4, look: 1 }, { t });
        D.friend(234, 72, { kind: 'hedgehog', tier: 1, look: -1 }, { t });
        const x = on ? t * 90 % 380 - 40 : 78;
        D.thief({ kind: 'raccoon', x, y: 138, r: 20, id: 1, loot: 1, hp: 1, max: 1, slow: 0, hit: 0, dir: 1 }, t);
        D.thief({ kind: 'weasel', x: x + 74, y: 142, r: 17, id: 2, loot: 0, hp: 1, max: 1, slow: 0, hit: 0, dir: 1 }, t);
        for (let i = 0; i < 6; i++) D.pic('acorn', 262 + [-18, 0, 18, -9, 9, 0][i], 156 - [0, 0, 0, 16, 16, 32][i], 0.72);
      },
    },
    {
      dir: 'jump-rope', name: '폴짝! 다 같이 줄넘기', line: '다 같이 뜬 순간에 줄을 휙!',
      tags: ['타이밍', '박자', '줄넘기'],
      best: 'jump-rope-best', unit: '점', bg: '#cfeaf7',
      art(D, c, t, on) {
        D.begin(c, t);
        D.oval(150, 172, 170, 40, '#efd9a8', 4, 1);
        const q = on ? t * 1.1 % 1 : 0.5, up = Math.sin(q * Math.PI), a = on ? Math.PI * 2 * q : Math.PI, front = a <= Math.PI + 0.01;
        const rope = () => D.rope(42, 258, 118, 14, 172, a);
        if (!front) rope();
        D.pic('cat', 24, 142, 1); D.pic('dog', 276, 142, 1);
        ['frog', 'bear', 'rabbit'].forEach((k, i) => D.jumper(k, 94 + i * 56, 164, up * [52, 32, 44][i], { ok: up > 0.5 }));
        if (front) rope();
      },
    },
    {
      dir: 'cactus-duel', name: '찌익! 선인장 결투', line: '몸짓을 읽고 한 수 앞서 쏴요.',
      tags: ['수읽기', '결투', '물총'],
      best: 'cactus-duel-best', unit: '점', bg: '#ffe9c4',
      art(D, c, t, on) {
        D.begin(c, t);
        D.oval(150, 196, 230, 48, '#f2c489', 4, 1);
        const q = t % 1.6, fire = !on || q < 0.5;
        if (fire) D.jet(134, 176, 118, on ? Math.min(1, q * 8) : 1, false, t);
        D.cactus('me', 58, 164, { act: fire ? 'shoot' : 'drink', t });
        D.cactus('hasty', 246, 164, { act: fire ? 'guard' : 'shoot', dir: -1, hint: !fire, t });
      },
    },
    {
      dir: 'tug-tug', name: '영차! 밀당 줄다리기', line: '확 당길 때 탁 놓으면 꽈당!',
      tags: ['타이밍', '밀당', '줄다리기'],
      best: 'tug-tug-best', unit: '점', bg: '#cfeaf7',
      art(D, c, t, on) {
        D.begin(c, t);
        c.fillStyle = '#bfe3a4'; c.fillRect(-20, 112, 340, 90); D.stroke([[-20, 112], [320, 112]], 4);
        D.oval(150, 158, 46, 13, '#8a5f3f', 3.6, 1);
        const down = !on || t % 2.4 > 1.4, x = on ? Math.sin(t * 5) * (down ? 0 : 5) : 0;
        D.rope(20, 284, 128, down ? 10 : 0, 150 + x, t);
        ['squirrel', 'rabbit'].forEach((n, i) => D.animal(n, 38 + i * 50 + x, 160, { lean: down ? -0.3 : 0.1 }));
        [0, 1].forEach(i => D.animal('raccoon', 214 + i * 50 + x, 160, { dir: -1, lean: 0.35, down, t }));
      },
    },
    {
      dir: 'penguin-huddle', name: '오들오들! 펭귄 허들', line: '추운 펭귄을 안쪽으로 옮겨 줘요.',
      tags: ['퍼즐', '자리바꾸기', '펭귄'],
      best: 'penguin-huddle-best', unit: '점', bg: '#c9dcf2',
      art(D, c, t, on) {
        D.begin(c, t);
        D.oval(168, 104, 134, 80, '#eef6fd', 4, 1);
        [[136, 52], [204, 52], [102, 100], [170, 100], [238, 100], [136, 148], [204, 148]].forEach(([x, y], i) => D.penguin(x, y, { id: i, warm: i === 2 ? 0.2 : i % 3 ? 0.9 : 0.6, baby: i === 3 }, { t: on ? t : 0.3 }));
        if (on) D.snow(-10, -10, 310, 200, Math.PI, 1, t);
        c.save(); c.translate(8, -234); D.cloud(Math.PI, false, 1, t); c.restore();
      },
    },
    {
      dir: 'dream-sheep', name: '스르륵! 꿈나라 양', line: '쓱 그리면 스르륵, 하품은 줄줄이!',
      tags: ['그리기', '순발력', '힐링'],
      best: 'dream-sheep-best', unit: '점', bg: '#bdbcec',
      art(D, c, t, on, scale) {
        D.begin(c, t, scale);
        D.dot(150, 112, 104, '#d3d2f6', 80); D.dot(150, 116, 70, '#fff1cf', 54);
        D.bed(150, 122, { t }); D.sheep(210, 106, { t, cast: on ? 0.5 + Math.sin(t * 8) * 0.5 : 0, color: '#ffd24a', mood: on ? 'joy' : 'idle' });
        D.friend(50, 128, 'bunny', { t, mood: on ? 'yawn' : 'loud' }); D.friend(264, 140, 'raccoon', { t, id: 2, mood: on ? 'yawn' : 'loud', size: 0.95 });
        if (on) for (const [x, y, m] of [[50, 62, 'V'], [264, 76, 'Z']]) D.mark(m, x, y + Math.sin(t * 6 + x) * 4, 13);
        else { D.bubble(50, 74, ['V']); D.bubble(262, 84, ['Z', 'h']); }
      },
    },
    {
      dir: 'band-shotgun', name: '탕탕탕! 건전한 공연문화', line: '우리 멤버는 피하고 불량 관객만 빵!',
      tags: ['슈팅', '순발력', '밴드'],
      best: 'band-shotgun-best', unit: '점', bg: '#d9cdf2',
      art(D, c, t, on) {
        D.begin(c, t);
        c.fillStyle = '#efc797'; c.fillRect(-20, 128, 340, 80); D.stroke([[-20, 128], [320, 128]], 4);
        const q = on ? t * 1.3 % 1 : 0, gone = on && q > 0.25, k = (q - 0.25) / 0.75;
        D.fan(44, 62, 1, { t }); D.fan(112, 54, 0, { t: t + 1 });
        c.save(); if (gone) { c.translate(196 + k * 90, 58 - k * 170); c.rotate(k * 7); D.fan(0, 0, 4, { stuck: true, face: 'dizzy' }); } else D.fan(196, 58, 4, { kind: 'boo', heat: 0.6, t }); c.restore();
        D.member('vocal', 258, 118, { act: on ? 'go' : 'home', t });
        const a = Math.atan2(58 - 146, 196 - 128);
        if (on && !gone) D.plunger(150 + q * 180, 118 - q * 230, a, 0.8);
        D.bunny(116, 134, a, { load: gone ? 1 : 2, kick: gone ? Math.max(0, 1 - k * 4) : 0, t });
      },
    },
  ];

  // 지워진 게임들. 로고를 5번 누르면 나온다. 칸 모양은 GAMES와 같다
  const GONE = [
    {
      dir: 'puppy-snack', name: '시치미 뚝! 강아지', line: '주인이 안 볼 때만 몰래 냠냠.',
      tags: ['눈치', '타이밍', '강아지'],
      best: 'puppy-snack-best', unit: '점', bg: '#d5e6fb',
      art(D, c, t, on) {
        D.begin(c, t);
        c.scale(0.92, 0.92);
        c.translate(-37, -343);
        D.dog({ mood: on ? 'eat' : 'innocent', puff: on ? 0.5 : 0, squash: 0, chew: t * 16 });
      },
    },
    {
      dir: 'hamster-shot', name: '빵빵! 햄스터 새총', line: '치즈를 먹을수록 볼이 빵빵해져요!',
      tags: ['새총', '조준', '햄스터'],
      best: 'hamster-shot-best', unit: '점', bg: '#cfeaf5',
      art(D, c, t, on) {
        D.begin(c, t);
        const q = on ? t * 0.9 % 1 : 0.45, x = 40 + q * 220, y = 128 - Math.sin(q * Math.PI) * 62, n = Math.floor(q * 6);
        for (let i = 0; i < 6; i++) {
          const k = (i + 0.7) / 6;
          if (i >= n) D.snack(['cheese', 'star', 'cheese', 'cookie', 'cheese', 'star'][i], 40 + k * 220, 128 - Math.sin(k * Math.PI) * 62, 40, Math.sin(t * 3 + i) * 0.15);
        }
        D.snack('star', 150, 146, 44, Math.sin(t * 3) * 0.15); D.snack('cheese', 86, 158, 36, 0.2); D.snack('cheese', 214, 158, 36, -0.2);
        D.hamster(x, y, 24 + n * 4, { mood: n > 3 ? 'fat' : on ? 'yum' : 'fly', t, rot: (q - 0.5) * 0.6, look: 0.6 });
      },
    },
    {
      dir: 'cup-chick', name: '쉿! 컵 속 병아리', line: '고양이가 눈 감은 틈에 컵을 바꿔요.',
      tags: ['눈치', '속이기', '병아리'],
      best: 'cup-chick-best', unit: '점', bg: '#ffe6c7',
      art(D, c, t, on) {
        D.begin(c, t);
        const shut = !on || t % 2 > 1;
        c.save(); c.translate(150, 62); c.scale(0.86, 0.86); D.cat('cheese', 0, 0, { eye: shut ? 'shut' : 'open', look: [on ? Math.sin(t * 3) * 120 : 0, 90], t }); c.restore();
        c.fillStyle = '#e9bd8a'; c.fillRect(-20, 116, 340, 90); D.stroke([[-20, 116], [320, 116]], 4);
        c.save(); c.scale(0.86, 0.86);
        [74, 174, 274].forEach((x, i) => D.cup(x, 160, { id: i, chick: i === 1 }, { t }));
        c.restore();
      },
    },
  ];

  // 크레딧(credits.js)도 같은 목록을 쓴다. 거기에는 카드 목록이 없으니 여기서 끝낸다
  window.DANGGAM = { GAMES, GONE };
  if (!document.getElementById('games')) return;

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const attic = document.getElementById('attic');

  function make(tag, parent, cls, str) {
    const el = parent.appendChild(document.createElement(tag));
    if (cls) el.className = cls;
    if (str) el.textContent = str;
    return el;
  }

  const addCard = listId => game => {
    const link = make('a', make('li', document.getElementById(listId)));
    link.href = game.dir + '/index.html';
    const canvas = make('canvas', link);
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.background = game.bg;
    const info = make('div', link, 'info');
    make('h2', info, '', game.name);
    make('p', info, '', game.line);
    const tags = make('div', info, 'tags');
    game.tags.forEach(tag => make('span', tags, '', '#' + tag));
    const best = make('span', info, 'best');
    best.hidden = true;
    return { game, link, canvas, best, draw: null, seen: true, on: false };
  };
  const cards = [...GAMES.map(addCard('games')), ...GONE.map(addCard('gone'))];

  // 게임마다 window.Draw를 덮어쓰므로, 차례로 읽으면서 바로 챙겨 둔다
  (async () => {
    for (const card of cards) {
      await new Promise(done => {
        const s = document.createElement('script');
        s.src = card.game.dir + '/js/draw.js';
        s.onload = () => { card.draw = window.Draw; done(); };
        s.onerror = done;
        document.body.appendChild(s);
      });
      if (calm) paint(card, 0.3);
    }
  })();

  // 그림 하나가 잘못돼도 나머지 카드와 링크는 살아 있게 한다
  function paint(card, t) {
    const { canvas } = card;
    if (!card.draw || !canvas.clientWidth) return; // 숨은 목록은 그리지 않는다
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const c = canvas.getContext('2d'), scale = w / 300;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.lineCap = c.lineJoin = 'round';
    c.save();
    try { card.game.art(card.draw, c, t, card.on, scale); } catch (e) { console.error(card.game.dir, e); card.draw = null; }
    c.restore();
  }

  function frame(ms) {
    cards.forEach(card => { if (card.seen) paint(card, ms / 1000); });
    requestAnimationFrame(frame);
  }

  cards.forEach(card => {
    const set = on => () => { card.on = on; if (calm) paint(card, 0.3); };
    ['pointerenter', 'focus'].forEach(type => card.link.addEventListener(type, set(true)));
    ['pointerleave', 'pointercancel', 'blur'].forEach(type => card.link.addEventListener(type, set(false)));
  });

  if ('IntersectionObserver' in window) {
    const watch = new IntersectionObserver(entries => entries.forEach(e => {
      cards.find(card => card.canvas === e.target).seen = e.isIntersecting;
    }));
    cards.forEach(card => watch.observe(card.canvas));
  }

  // 이스터에그: 로고를 잇달아 5번 누르면 지워진 게임들이 나오고, 또 5번 누르면 숨는다
  let taps = 0, tapAt = 0;
  document.getElementById('logo').addEventListener('click', e => {
    taps = e.timeStamp - tapAt < 1200 ? taps + 1 : 1;
    tapAt = e.timeStamp;
    if (taps < 5) return;
    taps = 0;
    attic.hidden = !attic.hidden;
    if (attic.hidden) return;
    if (calm) cards.forEach(card => paint(card, 0.3));
    attic.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
  });

  // 게임을 하고 뒤로 돌아왔을 때도 새 기록이 보이게 한다
  window.addEventListener('pageshow', () => cards.forEach(({ game, best }) => {
    let v = 0;
    try { v = game.best ? +localStorage.getItem(game.best) || 0 : 0; } catch (e) { /* 저장 불가 환경 */ }
    best.hidden = !v;
    if (v) best.textContent = '최고 ' + v.toLocaleString('ko-KR') + game.unit;
  }));

  if (calm) window.addEventListener('resize', () => cards.forEach(card => paint(card, 0.3)));
  else requestAnimationFrame(frame);
})();
