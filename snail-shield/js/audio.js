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
    pop: e => { noise(0.05, { freq: 1500, vol: 0.22 }); tone(e.kind === 'boss' ? 160 : 380, 0.1, { to: e.kind === 'boss' ? 320 : 620, vol: 0.12 }); },
    wind: () => tone(520, 0.12, { to: 700, vol: 0.05 }),
    throw: () => noise(0.14, { freq: 1500, vol: 0.2, type: 'highpass' }),
    block: e => { // 통! 한가운데면 챙!
      noise(0.05, { freq: 1600, vol: 0.6 });
      tone(e.perfect ? 420 : 260, 0.12, { to: e.perfect ? 300 : 170, type: 'triangle', vol: 0.32 });
      if (e.perfect) { tone(1568, 0.3, { vol: 0.13 }); tone(2349, 0.22, { vol: 0.08, delay: 0.02 }); }
    },
    knock: e => {
      noise(0.09, { freq: 800, vol: 0.7 });
      tone(note((e.combo - 1) % 10), 0.2, { type: 'triangle', vol: 0.22, delay: 0.03 });
      if (e.chained) tone(note((e.combo + 1) % 10) * 2, 0.16, { vol: 0.13, delay: 0.09 });
      if (e.last) tone(900, 0.4, { to: 240, vol: 0.1, delay: 0.06 });
    },
    clash: () => { tone(1320, 0.1, { type: 'triangle', vol: 0.16 }); noise(0.04, { freq: 3000, vol: 0.4 }); },
    eat: () => [0, 0.09, 0.18].forEach((d, i) => { noise(0.05, { freq: 1100, vol: 0.4, delay: d }); tone(620 + i * 130, 0.07, { vol: 0.13, delay: d }); }),
    spill: () => { noise(0.12, { freq: 900, vol: 0.4 }); tone(340, 0.22, { to: 190, type: 'triangle', vol: 0.15 }); },
    heal: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, { vol: 0.15, delay: i * 0.07 })),
    hide: () => tone(420, 0.16, { to: 200, vol: 0.12 }),
    hurt: () => { noise(0.12, { freq: 600, vol: 0.9 }); tone(420, 0.35, { to: 130, type: 'triangle', vol: 0.32 }); },
    fever: () => [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.18, delay: i * 0.05 })),
    calm: () => tone(700, 0.3, { to: 350, vol: 0.12 }),
    clear: e => (e.clean ? [523, 659, 784, 1047] : [523, 659]).forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.19, delay: 0.15 + i * 0.1 })),
    level: e => { if (e.boss) [196, 185, 175, 98].forEach((f, i) => tone(f, 0.24, { type: 'square', vol: 0.1, delay: i * 0.18 })); },
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.5 + i * 0.22 })),
  };

  // 자작 루프 (0은 쉼표): 텃밭 행진곡
  const TUNE = [392, 0, 523, 0, 494, 523, 587, 0, 523, 0, 392, 0, 330, 0, 392, 0, 440, 0, 587, 0, 554, 587, 659, 0, 587, 0, 494, 0, 392, 0, 0, 0,
    659, 0, 659, 587, 523, 0, 587, 0, 659, 0, 784, 0, 523, 0, 0, 0, 440, 0, 440, 494, 523, 0, 440, 0, 392, 0, 494, 587, 523, 0, 0, 0];
  const BASS = [131, 196, 131, 196, 131, 196, 131, 196, 147, 220, 147, 220, 98, 196, 98, 196, 131, 196, 131, 196, 165, 196, 110, 165, 175, 220, 147, 220, 98, 196, 131, 0];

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
