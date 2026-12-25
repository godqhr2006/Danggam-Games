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

  // 삐약: 짧게 올라갔다 떨어지는 소리
  function peep(f, { vol = 0.12, delay = 0, dur = 0.09 } = {}) {
    tone(f, dur * 0.6, { to: f * 1.5, type: 'triangle', vol, delay });
    tone(f * 1.45, dur, { to: f * 0.95, type: 'triangle', vol: vol * 0.8, delay: delay + dur * 0.5 });
  }

  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
  const note = i => 440 * Math.pow(2, SCALE[Math.max(0, Math.min(SCALE.length - 1, i))] / 12);
  const squeak = (f, vol, delay = 0) => { tone(f, 0.07, { to: f * 1.6, vol, delay }); tone(f * 1.5, 0.08, { to: f * 1.1, vol: vol * 0.8, delay: delay + 0.06 }); };
  const SFX = {
    shoot: e => { tone(180, 0.12, { to: 520 + e.power * 300, type: 'sawtooth', vol: 0.09 }); noise(0.14, { freq: 1800, vol: 0.4, type: 'highpass' }); squeak(1100, 0.13, 0.05); },
    eat: e => {
      const k = Math.min(e.n - 1, 19), f = note(k % 10) * (k > 9 ? 2 : 1); // 먹을수록 음이 올라간다
      noise(0.05, { freq: e.kind === 'cookie' ? 900 : 2600, vol: 0.45 });
      tone(f, 0.15, { type: 'triangle', vol: 0.2 });
      if (e.kind === 'star') [f * 1.5, f * 2].forEach((q, i) => tone(q, 0.18, { vol: 0.13, delay: 0.05 + i * 0.05 }));
    },
    bonk: e => (e.kind === 'jelly' ? tone(240, 0.22, { to: 620, vol: 0.26 }) : (tone(260, 0.08, { to: 170, type: 'square', vol: 0.09 }), noise(0.05, { freq: 700, vol: 0.5 }))),
    wall: () => tone(210, 0.07, { to: 150, type: 'triangle', vol: 0.16 }),
    fire: () => { noise(0.45, { freq: 1400, vol: 0.6 }); tone(200, 0.4, { to: 900, type: 'sawtooth', vol: 0.09 }); squeak(1500, 0.14, 0.04); },
    fat: () => { tone(120, 0.35, { to: 420, vol: 0.32 }); noise(0.2, { freq: 500, vol: 0.9 }); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.17, delay: 0.08 + i * 0.05 })); },
    again: () => { tone(150, 0.3, { to: 90, type: 'sawtooth', vol: 0.12 }); tone(300, 0.3, { to: 900, vol: 0.2, delay: 0.1 }); },
    bed: () => { tone(300, 0.2, { to: 150, vol: 0.25 }); [784, 1047, 1319].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.17, delay: 0.1 + i * 0.07 })); },
    miss: () => tone(480, 0.3, { to: 200, vol: 0.12 }),
    clear: () => [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.2, delay: i * 0.08 })),
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.2 + i * 0.22 })),
  };

  // 자작 루프 (0은 쉼표): 통통거리는 간식 창고
  const TUNE = [784, 0, 659, 784, 0, 659, 523, 0, 587, 0, 698, 587, 0, 494, 392, 0, 523, 0, 659, 523, 0, 659, 784, 0, 880, 784, 698, 587, 523, 0, 0, 0,
    880, 0, 698, 880, 0, 698, 587, 0, 784, 0, 659, 784, 0, 659, 523, 0, 587, 698, 587, 494, 392, 494, 587, 698, 659, 0, 523, 0, 523, 0, 0, 0];
  const BASS = [131, 196, 131, 196, 98, 147, 98, 147, 131, 196, 131, 196, 175, 98, 131, 0, 175, 220, 175, 220, 131, 196, 131, 196, 98, 147, 98, 147, 131, 98, 131, 0];

  function startMusic(rush) {
    stopMusic();
    step = 0;
    const tick = () => {
      const n = TUNE[step % TUNE.length];
      if (n) tone(n, 0.15, { type: 'triangle', vol: 0.06 });
      if (step % 2 === 0 && BASS[(step / 2) % BASS.length]) tone(BASS[(step / 2) % BASS.length], 0.24, { vol: 0.1 });
      if (step % 4 !== 3) noise(0.05, { freq: step % 4 ? 5200 : 3200, vol: step % 4 ? 0.05 : 0.1, type: 'highpass' });
      step++;
      timer = setTimeout(tick, 150 / rush());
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
