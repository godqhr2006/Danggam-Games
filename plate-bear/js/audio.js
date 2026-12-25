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
  const clink = (f, vol, delay = 0) => { tone(f, 0.12, { type: 'triangle', vol, delay }); tone(f * 2.76, 0.07, { vol: vol * 0.5, delay }); };
  const SFX = {
    load: e => { clink(620 + e.n * 45, 0.2); noise(0.03, { freq: 2600, vol: 0.25 }); if (e.gold) [1047, 1319, 1568].forEach((f, i) => tone(f, 0.12, { vol: 0.12, delay: 0.05 + i * 0.05 })); },
    serve: e => { clink(note(e.n % 10) * 1.5, 0.18); noise(0.04, { freq: 1400, vol: 0.3, delay: 0.12 }); },
    done: e => [0, 2, 4].forEach((k, i) => tone(note((e.combo - 1) % 5 + k), 0.2, { type: 'triangle', vol: 0.2, delay: 0.1 + i * 0.07 })),
    close: () => { tone(500, 0.22, { to: 1000, vol: 0.14 }); tone(1319, 0.2, { type: 'triangle', vol: 0.15, delay: 0.14 }); },
    crash: e => { for (let i = 0; i < Math.min(8, e.n + 2); i++) { const d = 0.12 + i * 0.06 + Math.random() * 0.04; noise(0.09, { freq: 3400, vol: 0.55, delay: d, type: 'highpass' }); clink(900 + Math.random() * 1400, 0.13, d); } tone(500, 0.35, { to: 160, type: 'triangle', vol: 0.2 }); },
    trip: () => { tone(700, 0.14, { to: 1250, type: 'triangle', vol: 0.2 }); tone(1200, 0.26, { to: 520, type: 'triangle', vol: 0.2, delay: 0.13 }); noise(0.07, { freq: 700, vol: 0.6 }); }, // 냐앙!
    cat: () => tone(520, 0.3, { to: 380, vol: 0.09 }),
    fan: () => [0, 0.16].forEach(d => tone(660, 0.1, { type: 'square', vol: 0.05, delay: d })),
    blow: () => noise(1.5, { freq: 900, vol: 0.4 }),
    seat: () => { tone(1047, 0.2, { vol: 0.12 }); tone(1319, 0.24, { vol: 0.1, delay: 0.12 }); },
    leave: () => { tone(330, 0.24, { to: 247, type: 'triangle', vol: 0.26 }); tone(247, 0.36, { to: 165, type: 'triangle', vol: 0.26, delay: 0.2 }); },
    clear: e => (e.clean ? [523, 659, 784, 1047] : [523, 659]).forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.19, delay: 0.15 + i * 0.1 })),
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.5 + i * 0.22 })),
  };

  // 자작 루프 (0은 쉼표): 살금살금 식당 왈츠 느낌
  const TUNE = [523, 0, 0, 494, 523, 0, 659, 0, 587, 0, 0, 554, 587, 0, 440, 0, 494, 0, 0, 440, 494, 0, 587, 0, 523, 0, 392, 0, 0, 0, 0, 0,
    659, 0, 0, 622, 659, 0, 784, 0, 698, 0, 0, 659, 698, 0, 587, 0, 494, 0, 587, 0, 698, 0, 494, 0, 523, 0, 659, 0, 523, 0, 0, 0];
  const BASS = [131, 0, 196, 0, 147, 0, 220, 0, 98, 0, 196, 0, 131, 0, 196, 165, 131, 0, 196, 0, 175, 0, 220, 0, 98, 0, 247, 0, 131, 98, 131, 0];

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
