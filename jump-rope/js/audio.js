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
  const LAND = { rabbit: 660, frog: 220, squirrel: 880, bear: 110, turtle: 330 };
  const SFX = {
    land: e => (e.kind === 'bear' ? (tone(110, 0.14, { to: 60, vol: 0.32 }), noise(0.06, { freq: 300, vol: 0.4 })) : tone(LAND[e.kind], 0.09, { to: LAND[e.kind] * (e.kind === 'frog' ? 1.7 : 1.25), type: 'triangle', vol: 0.12 })),
    swing: () => noise(0.16, { freq: 1500, vol: 0.4 }),
    pass: e => { noise(0.05, { freq: 2600, vol: 0.45 }); const f = 523 * Math.pow(1.0595, Math.min(14, e.combo)); tone(f, 0.12, { type: 'triangle', vol: 0.2 }); if (e.perfect) tone(f * 1.5, 0.16, { type: 'triangle', vol: 0.18, delay: 0.06 }); if (e.double) [2, 2.5, 3].forEach((q, i) => tone(f * q, 0.14, { type: 'triangle', vol: 0.15, delay: 0.1 + i * 0.05 })); },
    trip: e => { if (e.why === 'bored') [330, 294, 262].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.2, delay: i * 0.13 })); else { noise(0.18, { freq: 500, vol: 0.7 }); tone(320, 0.3, { to: 90, type: 'square', vol: 0.12 }); } },
    join: () => [392, 523, 659, 784].forEach((f, i) => tone(f, 0.13, { type: 'triangle', vol: 0.18, delay: i * 0.08 })),
    heal: () => [784, 988, 1175].forEach((f, i) => tone(f, 0.16, { vol: 0.18, delay: 0.1 + i * 0.07 })),
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.4 + i * 0.22 })),
  };

  // 배경음은 친구들의 박자(반 박마다 한 번)에 맞춰 main이 부른다. 0은 쉼표
  const TUNE = [523, 0, 659, 0, 784, 0, 659, 0, 587, 0, 698, 0, 659, 0, 0, 0, 440, 0, 523, 0, 659, 0, 523, 0, 494, 0, 587, 0, 523, 0, 0, 0];
  const BASS = [131, 196, 175, 196, 110, 165, 98, 131];
  function beat(n) {
    const f = TUNE[n % TUNE.length];
    if (f) tone(f, 0.12, { type: 'triangle', vol: 0.05 });
    if (n % 4 === 0) tone(BASS[(n / 4) % BASS.length], 0.24, { vol: 0.12 });
    if (n % 2 === 0) noise(0.04, { freq: 4800, vol: 0.05, type: 'highpass' });
  }
  const startMusic = () => {}, stopMusic = () => {};

  window.Sound = {
    init, startMusic, stopMusic, beat,
    play(e) { if (SFX[e.type]) SFX[e.type](e); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
  };
})();
