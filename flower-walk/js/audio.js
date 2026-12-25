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
  const bark = (f, vol, delay = 0) => { tone(f, 0.06, { to: f * 1.5, type: 'square', vol: vol * 0.5, delay }); tone(f * 1.4, 0.09, { to: f * 0.7, type: 'triangle', vol, delay: delay + 0.05 }); };
  const SFX = {
    step: e => {
      const k = (e.n - 2) % 18, f = note(k > 9 ? 18 - k : k); // 걸을수록 올라갔다 내려오는 노래
      tone(f, 0.17, { type: 'triangle', vol: 0.2 });
      tone(f * 2, 0.1, { vol: 0.06, delay: 0.03 });
      if (e.hole !== undefined) { tone(700, 0.14, { to: 200, vol: 0.2 }); tone(220, 0.16, { to: 800, vol: 0.2, delay: 0.13 }); }
      if (e.key) [988, 1319, 1568].forEach((q, i) => tone(q, 0.14, { vol: 0.14, delay: 0.06 + i * 0.06 }));
    },
    back: () => tone(420, 0.1, { to: 280, type: 'triangle', vol: 0.15 }),
    bump: () => { tone(190, 0.09, { to: 140, type: 'triangle', vol: 0.2 }); noise(0.05, { freq: 500, vol: 0.4 }); },
    stuck: () => { tone(520, 0.3, { to: 300, type: 'triangle', vol: 0.15, delay: 0.1 }); tone(420, 0.3, { to: 240, type: 'triangle', vol: 0.12, delay: 0.3 }); },
    hint: () => [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.14, { vol: 0.09, delay: i * 0.07 })),
    bloom: e => {
      (e.star ? [523, 659, 784, 1047, 1319, 1568] : [523, 659, 784]).forEach((f, i) => tone(f, 0.26, { type: 'triangle', vol: 0.2, delay: i * 0.07 }));
      noise(0.5, { freq: 3500, vol: 0.12, type: 'highpass' });
      bark(420, 0.2, 0.5); if (e.star) bark(480, 0.2, 0.68);
    },
    dusk: () => [659, 523, 440].forEach((f, i) => tone(f, 0.3, { vol: 0.14, delay: i * 0.16 })),
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.3 + i * 0.22 })),
  };

  // 자작 루프 (0은 쉼표): 느긋하게 걷는 봄날
  const TUNE = [523, 0, 0, 659, 784, 0, 659, 0, 587, 0, 0, 659, 523, 0, 0, 0, 440, 0, 0, 523, 659, 0, 523, 0, 587, 0, 494, 0, 392, 0, 0, 0,
    523, 0, 0, 659, 784, 0, 880, 0, 784, 0, 0, 659, 698, 0, 0, 0, 659, 0, 587, 0, 523, 0, 494, 0, 523, 0, 0, 392, 523, 0, 0, 0];
  const BASS = [131, 196, 165, 196, 147, 196, 131, 196, 110, 165, 131, 165, 98, 147, 123, 147, 131, 196, 165, 196, 175, 220, 175, 220, 147, 196, 98, 147, 131, 196, 131, 0];

  function startMusic(rush) {
    stopMusic();
    step = 0;
    const tick = () => {
      const n = TUNE[step % TUNE.length];
      if (n) tone(n, 0.15, { type: 'triangle', vol: 0.06 });
      if (step % 2 === 0 && BASS[(step / 2) % BASS.length]) tone(BASS[(step / 2) % BASS.length], 0.24, { vol: 0.1 });
      if (step % 4 !== 3) noise(0.05, { freq: step % 4 ? 5200 : 3200, vol: step % 4 ? 0.05 : 0.1, type: 'highpass' });
      step++;
      timer = setTimeout(tick, 165 / rush());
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
