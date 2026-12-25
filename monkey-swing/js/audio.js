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
    release: e => {
      noise(0.16, { freq: 1900, vol: 0.2, type: 'highpass' });
      if (e.perfect) { const f = note(e.combo - 1); tone(f, 0.3, { to: f * 2, type: 'triangle', vol: 0.16 }); tone(f * 1.5, 0.22, { delay: 0.1, vol: 0.12 }); } else tone(330, 0.2, { to: 560, vol: 0.12 });
    },
    grab: e => { // 턱!
      noise(0.07, { freq: 900, vol: 0.5 });
      tone(200, 0.1, { to: 130, type: 'triangle', vol: 0.3 });
      if (e.points) tone(note(e.combo), 0.18, { type: 'triangle', vol: 0.18, delay: 0.03 });
    },
    banana: () => tone(1175, 0.1, { to: 1568, vol: 0.13 }),
    baby: e => { const f = 900 + e.n * 70; peep(f, { vol: 0.17 }); peep(f * 1.2, { vol: 0.14, delay: 0.1 }); },
    home: e => {
      [523, 659, 784].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.18, delay: i * 0.06 }));
      for (let i = 0; i < e.n; i++) { tone(note(i % 10), 0.14, { type: 'triangle', vol: 0.18, delay: 0.25 + i * 0.1 }); peep(1000 + i * 60, { vol: 0.09, delay: 0.27 + i * 0.1 }); }
    },
    heal: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, { vol: 0.16, delay: 0.9 + i * 0.07 })),
    crack: () => { noise(0.05, { freq: 2600, vol: 0.4 }); noise(0.05, { freq: 1800, vol: 0.35, delay: 0.07 }); },
    snap: () => { noise(0.12, { freq: 2200, vol: 0.7 }); tone(600, 0.5, { to: 160, type: 'triangle', vol: 0.2, delay: 0.05 }); },
    splash: () => { noise(0.45, { freq: 1100, vol: 0.9 }); tone(420, 0.3, { to: 110, vol: 0.25 }); [0.35, 0.47, 0.58].forEach((d, i) => tone(500 + i * 130, 0.07, { to: 760 + i * 130, vol: 0.12, delay: d })); },
    back: () => tone(392, 0.2, { to: 587, type: 'triangle', vol: 0.16 }),
    hippo: () => { tone(120, 0.32, { to: 520, type: 'triangle', vol: 0.4 }); noise(0.1, { freq: 500, vol: 0.4 }); },
    sting: () => { tone(170, 0.28, { to: 240, type: 'square', vol: 0.09 }); noise(0.06, { freq: 3000, vol: 0.35 }); },
    ouch: () => tone(500, 0.3, { to: 200, type: 'triangle', vol: 0.24, delay: 0.05 }),
    bite: () => { noise(0.07, { freq: 1500, vol: 0.8 }); tone(110, 0.2, { to: 60, type: 'square', vol: 0.14 }); },
    lose: e => { for (let i = 0; i < Math.min(5, e.n); i++) peep(1300 - i * 120, { vol: 0.1, delay: 0.08 + i * 0.07, dur: 0.12 }); },
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.5 + i * 0.22 })),
  };

  // 자작 루프 (0은 쉼표): 흔들흔들 정글
  const TUNE = [392, 0, 0, 523, 0, 587, 0, 0, 659, 0, 587, 0, 523, 0, 440, 0, 392, 0, 0, 440, 0, 523, 0, 0, 440, 0, 392, 0, 330, 0, 0, 0,
    349, 0, 0, 440, 0, 523, 0, 0, 587, 0, 523, 0, 440, 0, 587, 0, 659, 0, 659, 0, 587, 0, 494, 0, 523, 0, 0, 392, 523, 0, 0, 0];
  const BASS = [131, 0, 196, 131, 165, 0, 220, 0, 131, 0, 196, 131, 110, 0, 165, 0, 175, 0, 220, 175, 147, 0, 220, 0, 196, 0, 247, 196, 131, 196, 131, 0];

  function startMusic(rush) {
    stopMusic();
    step = 0;
    const tick = () => {
      const n = TUNE[step % TUNE.length];
      if (n) tone(n, 0.15, { type: 'triangle', vol: 0.06 });
      if (step % 2 === 0 && BASS[(step / 2) % BASS.length]) tone(BASS[(step / 2) % BASS.length], 0.24, { vol: 0.1 });
      if (step % 4 === 2) noise(0.04, { freq: 5000, vol: 0.07, type: 'highpass' });
      if (step % 8 === 3 || step % 8 === 6) tone(step % 8 === 3 ? 310 : 235, 0.07, { to: 180, vol: 0.12 }); // 봉고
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
