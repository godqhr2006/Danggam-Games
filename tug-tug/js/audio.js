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
    breath: () => { noise(0.45, { freq: 1900, vol: 0.28, type: 'highpass' }); tone(260, 0.45, { to: 560, type: 'triangle', vol: 0.14 }); },
    fake: () => tone(520, 0.2, { to: 300, type: 'triangle', vol: 0.14 }),
    heave: () => { tone(196, 0.1, { to: 260, type: 'square', vol: 0.12 }); tone(260, 0.28, { to: 150, type: 'square', vol: 0.13, delay: 0.1 }); },
    trip: e => { tone(900, 0.35, { to: 180, vol: 0.2 }); noise(0.16, { freq: 420, vol: 0.9 }); const f = 523 * Math.pow(1.0595, Math.min(12, e.combo)); (e.perfect ? [1, 1.26, 1.5, 2] : [1, 1.5]).forEach((q, i) => tone(f * q, 0.14, { type: 'triangle', vol: 0.2, delay: 0.12 + i * 0.06 })); },
    dragged: () => { noise(0.35, { freq: 500, vol: 0.5 }); tone(300, 0.3, { to: 150, type: 'triangle', vol: 0.18 }); },
    pant: () => [0, 0.16].forEach(d => noise(0.12, { freq: 1200, vol: 0.3, delay: d })),
    go: () => { tone(1568, 0.35, { type: 'square', vol: 0.07 }); tone(1661, 0.35, { type: 'square', vol: 0.05 }); },
    win: e => { noise(0.3, { freq: 380, vol: 0.9 }); (e.clean ? [523, 659, 784, 1047, 1319] : [523, 659, 784, 1047]).forEach((f, i) => tone(f, 0.2, { type: 'triangle', vol: 0.2, delay: 0.1 + i * 0.08 })); },
    lose: () => { noise(0.35, { freq: 340, vol: 0.9 }); [392, 330, 262].forEach((f, i) => tone(f, 0.2, { type: 'triangle', vol: 0.18, delay: 0.1 + i * 0.12 })); },
    heal: () => [784, 988, 1175].forEach((f, i) => tone(f, 0.16, { vol: 0.18, delay: 0.5 + i * 0.07 })),
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.5 + i * 0.22 })),
  };

  // 자작 루프 (0은 쉼표): 운동회 행진곡
  const TUNE = [392, 0, 392, 440, 494, 0, 392, 0, 523, 0, 494, 440, 392, 0, 0, 0, 440, 0, 440, 494, 523, 0, 440, 0, 587, 0, 523, 494, 440, 0, 0, 0,
    392, 0, 392, 440, 494, 0, 587, 0, 659, 0, 587, 523, 494, 0, 0, 0, 523, 0, 494, 440, 392, 0, 440, 494, 392, 0, 294, 0, 392, 0, 0, 0];
  const BASS = [98, 147, 98, 147, 131, 147, 98, 147, 110, 165, 110, 165, 147, 110, 147, 123, 98, 147, 98, 147, 131, 165, 98, 147, 131, 110, 98, 147, 147, 147, 98, 98];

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
