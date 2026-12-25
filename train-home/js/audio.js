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
  const toot = (f, vol, delay = 0) => { tone(f, 0.16, { type: 'triangle', vol, delay }); tone(f * 1.26, 0.16, { type: 'triangle', vol: vol * 0.7, delay }); };
  const SFX = {
    switch: () => { // 철컥!
      noise(0.04, { freq: 2600, vol: 0.55 });
      tone(320, 0.07, { to: 210, type: 'square', vol: 0.09 });
      noise(0.05, { freq: 1300, vol: 0.4, delay: 0.05 });
    },
    spawn: e => {
      if (e.kind === 'express') { toot(880, 0.13); toot(880, 0.13, 0.13); } else if (e.kind === 'gold') [1047, 1319, 1568].forEach((f, i) => tone(f, 0.14, { vol: 0.12, delay: i * 0.06 })); else toot(587, 0.07);
    },
    nap: () => { tone(330, 0.5, { to: 196, vol: 0.14 }); tone(300, 0.4, { to: 170, vol: 0.08, delay: 0.5 }); },
    wake: () => peep(760, { vol: 0.13 }),
    open: () => { noise(0.07, { freq: 1700, vol: 0.4 }); tone(520, 0.14, { to: 1040, type: 'triangle', vol: 0.17, delay: 0.03 }); },
    home: e => {
      const f = note((e.combo - 1) % 10);
      tone(f, 0.2, { type: 'triangle', vol: 0.22 }); tone(f * 1.5, 0.24, { type: 'triangle', vol: 0.15, delay: 0.07 });
      peep(1000 + (e.combo % 6) * 60, { vol: 0.08, delay: 0.12 });
      if (e.car === 'gold') [1047, 1319, 1568, 2093].forEach((q, i) => tone(q, 0.16, { vol: 0.13, delay: 0.1 + i * 0.06 }));
    },
    wrong: () => { noise(0.08, { freq: 700, vol: 0.6 }); tone(300, 0.2, { to: 210, type: 'triangle', vol: 0.26 }); tone(220, 0.36, { to: 130, type: 'triangle', vol: 0.26, delay: 0.17 }); },
    move: () => { tone(220, 0.7, { to: 660, type: 'triangle', vol: 0.16 }); [0, 0.14, 0.28].forEach(d => noise(0.05, { freq: 1100, vol: 0.4, delay: d })); noise(0.09, { freq: 600, vol: 0.8, delay: 1.5 }); },
    clear: e => (e.clean ? [523, 659, 784, 1047] : [523, 659]).forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.19, delay: 0.15 + i * 0.1 })),
    level: e => { if (e.grew) for (let i = 0; i < 6; i++) { noise(0.04, { freq: 1900, vol: 0.32, delay: 0.35 + i * 0.16 }); tone(330 + i * 60, 0.07, { type: 'triangle', vol: 0.1, delay: 0.35 + i * 0.16 }); } },
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.5 + i * 0.22 })),
  };

  // 자작 루프 (0은 쉼표): 칙칙폭폭 두 박자
  const TUNE = [523, 0, 659, 0, 784, 0, 659, 523, 587, 0, 698, 0, 587, 0, 0, 0, 494, 0, 587, 0, 698, 0, 587, 494, 523, 0, 659, 0, 784, 0, 0, 0,
    880, 0, 784, 0, 698, 0, 880, 0, 784, 0, 659, 0, 523, 0, 0, 0, 587, 0, 587, 659, 698, 0, 494, 0, 523, 0, 392, 0, 523, 0, 0, 0];
  const BASS = [131, 196, 165, 196, 147, 220, 147, 220, 98, 196, 147, 196, 131, 196, 165, 196, 175, 220, 175, 220, 131, 196, 131, 196, 147, 220, 98, 196, 131, 98, 131, 0];

  function startMusic(rush) {
    stopMusic();
    step = 0;
    const tick = () => {
      const n = TUNE[step % TUNE.length];
      if (n) tone(n, 0.15, { type: 'triangle', vol: 0.06 });
      if (step % 2 === 0 && BASS[(step / 2) % BASS.length]) tone(BASS[(step / 2) % BASS.length], 0.24, { vol: 0.1 });
      if (step % 4 !== 3) noise(0.05, { freq: step % 4 ? 5200 : 3200, vol: step % 4 ? 0.05 : 0.1, type: 'highpass' }); // 칙칙폭폭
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
