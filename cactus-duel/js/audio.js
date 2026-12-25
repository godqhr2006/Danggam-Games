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
  const SFX = {
    choose: e => tone({ drink: 520, guard: 390, shoot: 700 }[e.act], 0.06, { type: 'triangle', vol: 0.14 }),
    nope: () => tone(190, 0.1, { to: 140, type: 'triangle', vol: 0.18 }),
    tell: () => tone(880, 0.05, { vol: 0.07 }),
    tick: e => { noise(0.05, { freq: e.last ? 1800 : 900, vol: e.last ? 0.4 : 0.25 }); tone(e.last ? 330 : 220, 0.07, { type: 'triangle', vol: 0.12 }); },
    beat: e => {
      for (const [act, size, d] of [[e.me, e.mySize, 0], [e.foe, e.foeSize, 0.03]]) {
        if (act === 'drink') [420, 520, 640].forEach((f, i) => tone(f, 0.06, { to: f * 1.2, vol: 0.12, delay: d + i * 0.06 }));
        if (act === 'guard') noise(0.09, { freq: 700, vol: 0.25 });
        if (size) { noise(size === 2 ? 0.4 : 0.2, { freq: size === 2 ? 900 : 2200, vol: size === 2 ? 0.8 : 0.5 }); if (size === 2) tone(160, 0.35, { to: 60, vol: 0.3 }); }
      }
      const up = Math.pow(1.0595, Math.min(12, e.combo));
      if (e.kind === 'hit' || e.kind === 'big') [659, 880, 1047].forEach((f, i) => tone(f * up, 0.13, { type: 'triangle', vol: 0.2, delay: 0.1 + i * 0.05 }));
      if (e.kind === 'block' || e.kind === 'clash') tone(784 * up, 0.14, { type: 'triangle', vol: 0.18, delay: 0.1 });
      if (e.kind === 'hurt') tone(420, 0.3, { to: 120, type: 'square', vol: 0.11, delay: 0.08 });
    },
    go: () => [523, 784].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.2, delay: i * 0.1 })),
    win: e => (e.clean ? [523, 659, 784, 1047, 1319] : [523, 659, 784, 1047]).forEach((f, i) => tone(f, 0.2, { type: 'triangle', vol: 0.2, delay: 0.1 + i * 0.08 })),
    meet: e => (e.kind === 'boss' ? [196, 185, 175] : [330, 294, 330, 440]).forEach((f, i) => tone(f, e.kind === 'boss' ? 0.4 : 0.2, { type: 'triangle', vol: 0.18, delay: i * (e.kind === 'boss' ? 0.28 : 0.12) })),
    heal: () => [784, 988, 1175].forEach((f, i) => tone(f, 0.16, { vol: 0.18, delay: 0.5 + i * 0.07 })),
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.4 + i * 0.22 })),
  };

  // 배경음: 한 박을 넷으로 나눠 main이 부른다. 서부 영화 같은 살금살금 가락. 0은 쉼표
  const TUNE = [330, 0, 330, 392, 330, 0, 0, 0, 294, 0, 294, 330, 247, 0, 0, 0, 330, 0, 330, 392, 440, 0, 494, 0, 440, 392, 330, 294, 330, 0, 0, 0];
  const BASS = [82, 82, 98, 73, 82, 82, 110, 82];
  function beat(n) {
    const f = TUNE[n % 32]; if (f) tone(f, 0.12, { type: 'triangle', vol: 0.07 });
    if (n % 4 === 0) tone(BASS[(n / 4) % 8], 0.3, { vol: 0.16 }); if (n % 4 === 2) tone(BASS[((n - 2) / 4) % 8] * 1.5, 0.18, { vol: 0.09 });
    if (n % 2) noise(0.03, { freq: 5200, vol: 0.05, type: 'highpass' });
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
