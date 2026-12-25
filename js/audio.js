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

  // 짧은 노이즈: 치익, 퍽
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

  const SFX = {
    pour: () => { noise(0.16, { freq: 3500, vol: 0.22, type: 'highpass' }); tone(260, 0.09, { to: 140, vol: 0.18 }); },
    flip: () => { tone(380, 0.12, { to: 880, type: 'triangle', vol: 0.28 }); noise(0.07, { freq: 2500, vol: 0.35 }); },
    // 연속으로 꺼낼수록 음이 올라간다
    out: e => {
      const f = 392 * Math.pow(2, Math.min(e.chain - 1, 14) / 12);
      noise(0.08, { freq: 2200, vol: 0.45 });
      tone(f, 0.14, { to: f * 1.5, type: 'triangle', vol: 0.3 });
      if (e.gold) { tone(f * 2, 0.22, { delay: 0.05, vol: 0.22 }); tone(f * 3, 0.26, { delay: 0.1, vol: 0.14 }); }
    },
    chomp: () => { noise(0.05, { freq: 1400, vol: 0.3 }); tone(210, 0.07, { to: 120, type: 'square', vol: 0.08 }); },
    coin: () => { tone(1568, 0.07, { type: 'square', vol: 0.06 }); tone(2093, 0.12, { delay: 0.04, vol: 0.14 }); },
    party: () => [523, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, { type: 'square', vol: 0.09, delay: i * 0.09 })),
    clean: () => noise(0.14, { freq: 900, vol: 0.45 }),
    burn: () => { noise(0.45, { freq: 4000, vol: 0.4, type: 'highpass' }); tone(200, 0.3, { to: 60, type: 'sawtooth', vol: 0.18 }); },
    hurt: () => tone(520, 0.35, { to: 130, vol: 0.4 }),
    happy: () => [988, 1319].forEach((f, i) => tone(f, 0.16, { type: 'square', vol: 0.07, delay: i * 0.07 })),
    arrive: () => tone(660, 0.09, { type: 'triangle', vol: 0.12 }),
    angry: () => [300, 220].forEach((f, i) => tone(f, 0.18, { type: 'sawtooth', vol: 0.14, delay: i * 0.12 })),
    level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', delay: i * 0.08, vol: 0.2 })),
    gasoff: () => { noise(0.3, { freq: 600, vol: 0.8 }); tone(300, 0.6, { to: 50, vol: 0.35 }); },
    gason: () => { tone(2400, 0.03, { type: 'square', vol: 0.15 }); noise(0.35, { freq: 1100, vol: 0.9, delay: 0.05 }); tone(90, 0.3, { to: 180, vol: 0.4, delay: 0.05 }); },
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.2 + i * 0.22 })),
  };

  // 자작 루프 (0은 쉼표)
  const TUNE = [659, 0, 784, 659, 587, 0, 523, 0, 587, 659, 784, 0, 880, 784, 659, 0];
  const BASS = [131, 165, 147, 196, 175, 165, 147, 196];

  function startMusic(rush) {
    stopMusic();
    step = 0;
    const tick = () => {
      const n = TUNE[step % TUNE.length];
      if (n) tone(n, 0.15, { type: 'triangle', vol: 0.06 });
      if (step % 2 === 0) tone(BASS[(step / 2) % BASS.length], 0.24, { vol: 0.1 });
      step++;
      timer = setTimeout(tick, 220 / rush());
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
