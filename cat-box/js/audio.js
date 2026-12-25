// WebAudio로 직접 만드는 효과음과 배경음 (외부 파일 없음)
(function () {
  'use strict';

  let ac = null, master = null, muted = false, timer = null, step = 0;

  function init() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
  }

  function tone(freq, dur, { type = 'sine', to = freq, vol = 0.25, delay = 0 } = {}) {
    if (!ac) return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // 짧은 노이즈: 쓱, 퍽
  function noise(dur, { freq = 1200, vol = 0.5, delay = 0, type = 'lowpass' } = {}) {
    if (!ac) return;
    const t = ac.currentTime + delay, len = Math.ceil(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = ac.createBufferSource(), filter = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = buf;
    filter.type = type;
    filter.frequency.value = freq;
    g.gain.value = vol;
    src.connect(filter).connect(g).connect(master);
    src.start(t);
  }

  // 야옹: 올라갔다 내려오는 소리
  function meow(f, dur, { vol = 0.2, delay = 0 } = {}) {
    if (!ac) return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), filter = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f, t);
    o.frequency.linearRampToValueAtTime(f * 1.45, t + dur * 0.35);
    o.frequency.linearRampToValueAtTime(f * 0.95, t + dur);
    filter.type = 'bandpass';
    filter.Q.value = 2.5;
    filter.frequency.setValueAtTime(700, t);
    filter.frequency.linearRampToValueAtTime(2100, t + dur * 0.4);
    filter.frequency.linearRampToValueAtTime(800, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(filter).connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const note = i => 392 * Math.pow(2, SCALE[Math.max(0, Math.min(SCALE.length - 1, i))] / 12);

  const SFX = {
    tilt: () => noise(0.18, { freq: 900, vol: 0.3 }),
    // 많이 몰릴수록 묵직하게 쿵
    land: e => { tone(150, 0.1, { to: 60, vol: Math.min(0.4, 0.14 + e.n * 0.02) }); noise(0.05, { freq: 500, vol: 0.35 }); },
    // 연쇄와 연속이 쌓일수록 음이 올라간다
    pop: e => {
      const i = e.chain - 1 + Math.min(4, e.streak || 0), f = note(i);
      tone(f, 0.16, { to: f * 1.5, type: 'triangle', vol: 0.28 });
      tone(f * 2, 0.22, { delay: 0.05, vol: 0.16 });
      noise(0.07, { freq: 2400, vol: 0.35 });
      meow([520, 430, 470, 620, 700, 380, 320][e.cats[0].kind] * (1 + 0.06 * (e.chain - 1)), 0.26, { vol: 0.32, delay: 0.04 });
    },
    open: () => { noise(0.16, { freq: 1800, vol: 0.5 }); tone(330, 0.12, { to: 660, type: 'triangle', vol: 0.2, delay: 0.04 }); },
    wake: () => meow(360, 0.34, { vol: 0.3, delay: 0.05 }),
    gift: () => [1047, 1319, 1568].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.16, delay: i * 0.06 })),
    churu: () => {
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.18, { type: 'square', vol: 0.09, delay: i * 0.05 }));
      [480, 560, 640].forEach((f, i) => meow(f, 0.3, { vol: 0.25, delay: 0.08 + i * 0.07 }));
    },
    enter: () => tone(520, 0.1, { to: 260, type: 'triangle', vol: 0.12 }),
    clear: () => [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.25, { type: 'square', vol: 0.09, delay: i * 0.07 })),
    bump: () => tone(190, 0.07, { to: 120, vol: 0.22 }),
    grow: () => { noise(0.3, { freq: 700, vol: 0.5 }); tone(130, 0.4, { to: 390, type: 'triangle', vol: 0.3 }); },
    level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', delay: i * 0.08, vol: 0.2 })),
    over: () => { [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.2 + i * 0.22 })); meow(330, 0.8, { vol: 0.3, delay: 0.1 }); },
  };

  // 자작 루프 (0은 쉼표): 살금살금 걷는 느낌
  const TUNE = [523, 0, 0, 622, 659, 0, 784, 0, 698, 0, 587, 0, 659, 0, 0, 0, 523, 0, 0, 622, 659, 0, 880, 0, 784, 698, 659, 587, 523, 0, 0, 0];
  const BASS = [131, 196, 165, 196, 147, 196, 131, 196, 131, 196, 175, 220, 196, 147, 131, 196];

  function startMusic(rush) {
    stopMusic();
    step = 0;
    const tick = () => {
      const n = TUNE[step % TUNE.length];
      if (n) tone(n, 0.15, { type: 'triangle', vol: 0.06 });
      if (step % 2 === 0) tone(BASS[(step / 2) % BASS.length], 0.24, { vol: 0.1 });
      step++;
      timer = setTimeout(tick, 190 / rush());
    };
    tick();
  }

  function stopMusic() { clearTimeout(timer); timer = null; }

  window.Sound = {
    init, startMusic, stopMusic,
    play(e) { if (SFX[e.type]) SFX[e.type](e); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
  };
})();
