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

  // 짧은 노이즈: 바삭, 퍽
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

  // 돌아보기와 척은 소리도 똑같다. 소리만 듣고 구별할 수 없다
  const huh = () => tone(330, 0.16, { to: 440, type: 'triangle', vol: 0.16 });

  const SFX = {
    // 욕심낼수록 씹는 소리가 높아진다
    munch: e => {
      noise(0.05, { freq: 1100 + e.mult * 500, vol: 0.38 });
      tone(170 + e.mult * 45, 0.06, { to: 110 + e.mult * 30, type: 'square', vol: 0.05 });
    },
    gulp: e => {
      if (!e.gain) return;
      tone(420, 0.13, { to: 150, vol: 0.4 });
      if (!e.close) return;
      const f = 523 * Math.pow(2, Math.min(e.streak - 1, 12) / 12);
      [1, 1.26, 1.5, 2].forEach((k, i) => tone(f * k, 0.18, { type: 'triangle', vol: 0.2, delay: 0.05 + i * 0.05 }));
    },
    plate: () => [1047, 1319, 1568].forEach((f, i) => tone(f, 0.12, { type: 'square', vol: 0.06, delay: i * 0.05 })),
    turn: huh, feint: huh,
    twitch: () => { tone(880, 0.07, { type: 'square', vol: 0.1 }); tone(1175, 0.12, { type: 'square', vol: 0.1, delay: 0.08 }); },
    whip: () => tone(700, 0.12, { to: 1500, type: 'square', vol: 0.1 }),
    caught: () => { noise(0.2, { freq: 900, vol: 0.7 }); tone(700, 0.4, { to: 110, type: 'sawtooth', vol: 0.2 }); },
    late: () => [392, 311, 233].forEach((f, i) => tone(f, 0.2, { type: 'triangle', vol: 0.25, delay: i * 0.12 })),
    heal: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.2, { vol: 0.16, delay: 0.25 + i * 0.07 })),
    catcome: () => tone(520, 0.2, { to: 700, type: 'triangle', vol: 0.14 }),
    meow: () => { tone(620, 0.16, { to: 1050, type: 'sawtooth', vol: 0.14 }); tone(1050, 0.32, { to: 480, type: 'sawtooth', vol: 0.14, delay: 0.15 }); },
    tick: () => tone(1500, 0.04, { type: 'square', vol: 0.05 }),
    level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', delay: 0.15 + i * 0.08, vol: 0.2 })),
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.3 + i * 0.22 })),
  };

  // 살금살금 걷는 느낌의 자작 루프 (0은 쉼표)
  const TUNE = [392, 0, 466, 0, 523, 0, 466, 392, 0, 349, 0, 392, 0, 0, 294, 0, 392, 0, 466, 0, 587, 0, 523, 466, 0, 523, 0, 392, 0, 0, 0, 0];
  const BASS = [98, 147, 98, 147, 87, 131, 98, 147];

  // state()는 { rate, hush }. 주인이 돌아보면 가락이 숨을 죽인다
  function startMusic(state) {
    stopMusic();
    step = 0;
    const tick = () => {
      const { rate, hush } = state(), n = TUNE[step % TUNE.length];
      if (n && !hush) tone(n, 0.11, { type: 'triangle', vol: 0.075 });
      if (step % 2 === 0) tone(BASS[(step / 2) % BASS.length], 0.16, { vol: hush ? 0.07 : 0.13 });
      step++;
      timer = setTimeout(tick, 175 / rate);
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
