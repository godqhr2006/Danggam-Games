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
  // 표시마다 음이 하나씩. 연속이 이어지면 조금씩 높아진다
  const PITCH = { h: 0, v: 1, V: 2, A: 3, Z: 4, O: 5 };
  const SFX = {
    draw: () => noise(0.07, { freq: 2600, vol: 0.1, type: 'highpass' }),
    cast: e => { const f = note(PITCH[e.mark]) * Math.pow(1.0595, Math.min(7, Math.floor(e.combo / 5))); for (let i = 0; i < Math.min(4, e.n); i++) { tone(f * [1, 1.26, 1.5, 2][i], 0.3, { type: 'triangle', vol: 0.19, delay: i * 0.055 }); tone(f * 2 * [1, 1.26, 1.5, 2][i], 0.18, { vol: 0.08, delay: i * 0.055 }); } noise(0.1, { freq: 4200, vol: 0.16, type: 'highpass' }); },
    miss: () => tone(240, 0.14, { to: 150, type: 'triangle', vol: 0.17 }),
    blur: () => tone(330, 0.09, { to: 260, vol: 0.12 }),
    sleep: e => { const f = 520 * Math.pow(1.122, Math.min(6, e.depth)); tone(f, 0.34, { to: f * 0.62, vol: 0.2, delay: 0.05 }); if (e.kind === 'boss') [523, 659, 784, 1047].forEach((q, i) => tone(q, 0.26, { type: 'triangle', vol: 0.2, delay: 0.1 + i * 0.09 })); },
    yawn: e => { if (e.n) { tone(300 + e.depth * 60, 0.3, { to: 470 + e.depth * 70, vol: 0.16 }); noise(0.25, { freq: 900, vol: 0.18 }); } },
    spawn: e => { if (e.kind === 'boss') SFX.call(); else if (e.kind === 'mole') noise(0.3, { freq: 260, vol: 0.5 }); else if (e.kind === 'chick') peep(1100, { vol: 0.06 }); },
    call: () => [[620, 760, 0], [760, 760, 0.13], [900, 1100, 0.26], [1100, 560, 0.42]].forEach(([f, to, delay]) => tone(f, 0.16, { to, type: 'sawtooth', vol: 0.09, delay })),
    wake: e => { noise(0.28, { freq: 3000, vol: 0.55 }); [1320, 990, 1480].forEach((f, i) => tone(f, 0.2, { type: 'square', vol: 0.07, delay: i * 0.05 })); tone(220, 0.3, { to: 110, vol: 0.28 }); if (e.lives) tone(392, 0.3, { to: 300, type: 'triangle', vol: 0.14, delay: 0.3 }); },
    clear: e => [523, 659, 784, 1047, 1319].slice(0, e.heal ? 5 : 4).forEach((f, i) => tone(f, 0.28, { type: 'triangle', vol: 0.18, delay: i * 0.11 })),
    level: () => [392, 523].forEach((f, i) => tone(f, 0.2, { type: 'triangle', vol: 0.16, delay: i * 0.12 })),
    over: () => [523, 440, 349, 262].forEach((f, i) => tone(f, 0.4, { type: 'triangle', delay: 0.35 + i * 0.24 })),
  };

  // 자작 루프 (0은 쉼표): 세 박자 자장가
  const TUNE = [659, 0, 784, 659, 523, 0, 587, 0, 698, 587, 494, 0, 523, 0, 659, 784, 880, 0, 784, 0, 0, 0, 0, 0,
    880, 0, 784, 698, 659, 0, 698, 0, 659, 587, 523, 0, 587, 0, 659, 587, 494, 0, 523, 0, 0, 0, 0, 0];
  const CHORD = [[131, 330, 392], [98, 294, 392], [110, 330, 440], [98, 294, 392], [87, 349, 440], [131, 330, 392], [98, 294, 349], [131, 330, 392]];

  function startMusic(rush) {
    stopMusic();
    step = 0;
    const tick = () => {
      const n = TUNE[step % TUNE.length], c = CHORD[Math.floor(step / 6) % CHORD.length], b = step % 6;
      if (n) { tone(n, 0.3, { type: 'triangle', vol: 0.055 }); tone(n * 2, 0.2, { vol: 0.02 }); }
      if (!b) tone(c[0], 0.42, { vol: 0.12 }); else if (b % 2 === 0) { tone(c[1], 0.16, { vol: 0.045 }); tone(c[2], 0.16, { vol: 0.04 }); }
      if (b === 2 || b === 4) noise(0.04, { freq: 5200, vol: 0.04, type: 'highpass' });
      step++;
      timer = setTimeout(tick, 200 / rush());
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
