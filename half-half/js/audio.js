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

  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
  const note = i => 440 * Math.pow(2, SCALE[Math.max(0, Math.min(SCALE.length - 1, i))] / 12);
  const SFX = {
    order: () => { noise(0.07, { freq: 500, vol: 0.4 }); tone(300, 0.1, { to: 220, type: 'triangle', vol: 0.16 }); },
    grab: () => tone(900, 0.04, { vol: 0.06 }),
    cut: () => { // 싹둑
      noise(0.09, { freq: 4200, vol: 0.4, type: 'highpass' });
      noise(0.1, { freq: 900, vol: 0.75, delay: 0.05 });
      tone(210, 0.1, { to: 90, type: 'triangle', vol: 0.4, delay: 0.05 });
    },
    swish: () => noise(0.14, { freq: 2600, vol: 0.14, type: 'highpass' }),
    clang: () => { [1870, 2490, 3310].forEach(f => tone(f, 0.3, { type: 'square', vol: 0.05 })); noise(0.05, { freq: 5000, vol: 0.4, type: 'highpass' }); },
    fly: () => tone(300, 0.22, { to: 760, vol: 0.09 }),
    share: e => {
      if (e.grade === 'ok') { tone(440, 0.12, { type: 'triangle', vol: 0.2 }); tone(415, 0.18, { type: 'triangle', vol: 0.18, delay: 0.12 }); return; }
      const n = { good: 2, great: 3, perfect: 5 }[e.grade], up = Math.min(5, Math.max(0, e.combo - 1)); // 이어질수록 음이 올라간다
      for (let i = 0; i < n; i++) tone(note(Math.min(9, i * 2 + up) % 10), 0.2, { type: 'triangle', vol: 0.2, delay: i * 0.06 });
      if (e.grade === 'perfect') [2093, 2637, 3136].forEach((f, i) => tone(f, 0.3, { vol: 0.1, delay: 0.26 + i * 0.05 }));
    },
    munch: () => noise(0.06, { freq: 1500, vol: 0.22 }),
    bad: () => { tone(392, 0.2, { to: 330, type: 'triangle', vol: 0.26 }); tone(311, 0.45, { to: 196, type: 'triangle', vol: 0.26, delay: 0.18 }); },
    late: () => { [0, 0.14].forEach(d => tone(180, 0.12, { type: 'square', vol: 0.1, delay: d })); tone(260, 0.4, { to: 130, type: 'triangle', vol: 0.22, delay: 0.28 }); },
    tick: e => tone(e.s === 1 ? 1320 : 990, 0.06, { type: 'square', vol: 0.05 }),
    cover: () => noise(0.25, { freq: 1100, vol: 0.35 }),
    heal: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, { vol: 0.16, delay: 0.3 + i * 0.07 })),
    level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', delay: i * 0.08, vol: 0.2 })),
    toss: () => tone(240, 0.24, { to: 640, type: 'triangle', vol: 0.12 }),
    slice: e => {
      SFX.cut();
      if (e.grade !== 'ok') { const f = note(e.hits + 1); tone(f, 0.18, { type: 'triangle', vol: 0.2, delay: 0.06 }); if (e.grade === 'perfect') tone(f * 2, 0.24, { vol: 0.14, delay: 0.12 }); }
    },
    all: () => [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.16, delay: 0.2 + i * 0.06 })),
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.5 + i * 0.22 })),
  };

  // 자작 루프 (0은 쉼표): 통통 튀는 간식 시간
  const TUNE = [659, 0, 784, 659, 0, 523, 587, 0, 659, 0, 523, 0, 440, 0, 392, 0, 523, 0, 587, 659, 0, 784, 880, 0, 784, 659, 587, 0, 523, 0, 0, 0,
    880, 0, 784, 880, 0, 659, 784, 0, 698, 0, 659, 0, 587, 0, 440, 0, 494, 0, 587, 698, 0, 880, 784, 0, 659, 587, 494, 587, 523, 0, 0, 0];
  const BASS = [131, 196, 165, 196, 110, 165, 131, 165, 131, 196, 175, 220, 147, 196, 131, 0, 175, 220, 131, 196, 147, 220, 110, 165, 147, 175, 98, 147, 98, 196, 131, 0];

  function startMusic(rush) {
    stopMusic();
    step = 0;
    const tick = () => {
      const n = TUNE[step % TUNE.length];
      if (n) tone(n, 0.15, { type: 'triangle', vol: 0.06 });
      if (step % 2 === 0 && BASS[(step / 2) % BASS.length]) tone(BASS[(step / 2) % BASS.length], 0.24, { vol: 0.1 });
      if (step % 4 === 2) noise(0.04, { freq: 5000, vol: 0.07, type: 'highpass' });
      step++;
      timer = setTimeout(tick, 170 / rush());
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
