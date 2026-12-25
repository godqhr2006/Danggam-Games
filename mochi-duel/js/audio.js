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

  // 짧은 노이즈: '퍽' 하는 타격감
  function noise(dur, { freq = 1200, vol = 0.5, delay = 0 } = {}) {
    if (!ac) return;
    const t = ac.currentTime + delay, len = Math.ceil(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = ac.createBufferSource(), filter = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = buf;
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    g.gain.value = vol;
    src.connect(filter).connect(g).connect(master);
    src.start(t);
  }

  const SFX = {
    roll: () => tone(300, 0.18, { to: 700, type: 'triangle' }),
    thrust: () => tone(900, 0.09, { to: 300, type: 'triangle', vol: 0.15 }),
    bosshit: e => {
      noise(e.open ? 0.22 : 0.11, { freq: e.open ? 3200 : 2000, vol: e.open ? 0.9 : 0.55 });
      tone(e.open ? 220 : 180, e.open ? 0.3 : 0.14, { to: 40, vol: e.open ? 0.8 : 0.45 });
      tone(e.open ? 600 : 420, 0.12, { to: 100, type: 'square', vol: 0.1 });
      if (e.open) tone(1320, 0.25, { type: 'triangle', delay: 0.07 });
    },
    perfect: () => { noise(0.15, { freq: 8000, vol: 0.6 }); tone(1568, 0.4, { type: 'triangle', vol: 0.3 }); tone(2093, 0.5, { delay: 0.05 }); tone(110, 0.3, { to: 40, vol: 0.6 }); },
    impact: () => { noise(0.2, { freq: 700, vol: 0.8 }); tone(130, 0.32, { to: 35, vol: 0.7 }); },
    block: () => { noise(0.08, { freq: 5000, vol: 0.5 }); tone(1200, 0.1, { type: 'square', vol: 0.1 }); tone(1800, 0.18, { delay: 0.03 }); },
    guardbreak: () => tone(500, 0.3, { to: 80, type: 'sawtooth', vol: 0.15 }),
    hurt: () => { noise(0.18, { freq: 1500, vol: 0.8 }); tone(760, 0.32, { to: 240, vol: 0.3 }); },
    tired: () => tone(180, 0.14, { type: 'square', vol: 0.08 }),
    angry: () => [200, 240, 300].forEach((f, i) => tone(f, 0.2, { type: 'sawtooth', vol: 0.12, delay: i * 0.12 })),
    win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', delay: 0.15 + i * 0.13 })),
    lose: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.2 + i * 0.25 })),
  };

  // 자작 루프 (0은 쉼표)
  const TUNE = [523, 0, 659, 587, 784, 0, 659, 0, 698, 0, 880, 784, 659, 587, 523, 0];
  const BASS = [131, 196, 165, 196, 175, 220, 196, 147];

  function startMusic(isAngry) {
    stopMusic();
    step = 0;
    const tick = () => {
      const n = TUNE[step % TUNE.length];
      if (n) tone(n, 0.16, { type: 'triangle', vol: 0.07 });
      if (step % 2 === 0) tone(BASS[(step / 2) % BASS.length], 0.26, { vol: 0.12 });
      step++;
      timer = setTimeout(tick, isAngry() ? 160 : 210);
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
