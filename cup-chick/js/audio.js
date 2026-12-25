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
    swap: () => { noise(0.12, { freq: 1100, vol: 0.4 }); tone(260, 0.1, { to: 340, type: 'triangle', vol: 0.12 }); },
    fool: () => [784, 1047].forEach((f, i) => tone(f, 0.11, { type: 'triangle', vol: 0.18, delay: i * 0.06 })),
    seen: () => { tone(500, 0.12, { to: 760, type: 'square', vol: 0.09 }); tone(760, 0.14, { type: 'square', vol: 0.07, delay: 0.1 }); },
    refind: () => tone(480, 0.2, { to: 240, type: 'triangle', vol: 0.2 }),
    start: () => tone(660, 0.15, { type: 'triangle', vol: 0.18 }),
    ring: () => [2093, 2093].forEach((f, i) => { tone(f, 0.5, { vol: 0.16, delay: i * 0.12 }); tone(f * 1.5, 0.3, { vol: 0.07, delay: i * 0.12 }); }),
    empty: () => { tone(620, 0.16, { to: 900, vol: 0.18 }); tone(420, 0.25, { to: 300, vol: 0.16, delay: 0.16 }); },
    found: () => { noise(0.15, { freq: 700, vol: 0.6 }); tone(1500, 0.12, { to: 1900, type: 'triangle', vol: 0.16, delay: 0.05 }); tone(1500, 0.12, { to: 1900, type: 'triangle', vol: 0.16, delay: 0.2 }); },
    win: e => (e.clean ? [523, 659, 784, 1047, 1319] : [523, 659, 784]).forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.18, delay: i * 0.07 })),
    lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.2, { type: 'triangle', vol: 0.18, delay: i * 0.12 })),
    heal: () => [784, 988, 1175].forEach((f, i) => tone(f, 0.16, { vol: 0.18, delay: 0.3 + i * 0.07 })),
    nope: () => tone(190, 0.1, { to: 140, type: 'triangle', vol: 0.2 }),
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.4 + i * 0.22 })),
  };

  // 자작 루프 (0은 쉼표): 시치미 떼는 발걸음
  const TUNE = [392, 0, 0, 370, 392, 0, 494, 0, 440, 0, 0, 415, 440, 0, 0, 0, 392, 0, 0, 370, 392, 0, 587, 0, 523, 0, 494, 0, 440, 0, 0, 0,
    330, 0, 349, 0, 370, 0, 392, 0, 494, 0, 440, 0, 392, 0, 0, 0, 330, 0, 349, 0, 370, 0, 440, 0, 392, 0, 0, 294, 392, 0, 0, 0];
  const BASS = [98, 0, 147, 0, 98, 0, 147, 0, 110, 0, 165, 0, 110, 0, 147, 139, 98, 0, 147, 0, 123, 0, 147, 0, 110, 0, 147, 0, 98, 0, 98, 0];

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
