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
  let lastHit = 0;
  const soft = fn => e => { if (!ac || ac.currentTime - lastHit < 0.045) return; lastHit = ac.currentTime; fn(e); }; // 여럿이 한꺼번에 던져도 시끄럽지 않게
  const SFX = {
    call: () => { tone(330, 0.12, { to: 660, type: 'triangle', vol: 0.22 }); [659, 880].forEach((f, i) => tone(f, 0.12, { type: 'triangle', vol: 0.15, delay: 0.08 + i * 0.07 })); },
    merge: e => { const f = 392 * Math.pow(1.19, e.tier); [1, 1.26, 1.5, 2].forEach((q, i) => tone(f * q, 0.2, { type: 'triangle', vol: 0.2, delay: i * 0.055 })); noise(0.15, { freq: 3000, vol: 0.2, type: 'highpass' }); },
    move: () => tone(300, 0.08, { to: 380, type: 'triangle', vol: 0.15 }),
    nope: () => tone(190, 0.12, { to: 140, type: 'triangle', vol: 0.2 }),
    hit: soft(e => { if (e.kind === 'owl') { noise(0.09, { freq: 900, vol: 0.5 }); tone(200, 0.1, { to: 110, vol: 0.18 }); } else if (e.kind === 'rabbit') tone(880, 0.12, { to: 660, vol: 0.06 }); else noise(0.04, { freq: e.kind === 'hedgehog' ? 2600 : 1500, vol: 0.28 }); }),
    chase: e => { tone(700, 0.13, { to: 1100, type: 'triangle', vol: 0.13 }); if (e.back) [1047, 1319].forEach((f, i) => tone(f, 0.12, { vol: 0.13, delay: 0.08 + i * 0.06 })); if (e.kind === 'bear') [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.2, delay: i * 0.08 })); },
    steal: () => { tone(620, 0.16, { to: 260, type: 'square', vol: 0.09 }); tone(520, 0.18, { to: 200, type: 'square', vol: 0.09, delay: 0.14 }); },
    escape: () => tone(400, 0.3, { to: 180, vol: 0.12 }),
    wave: e => (e.boss ? [196, 185, 175] : [392, 523]).forEach((f, i) => tone(f, e.boss ? 0.35 : 0.18, { type: e.boss ? 'sawtooth' : 'triangle', vol: e.boss ? 0.1 : 0.18, delay: i * (e.boss ? 0.28 : 0.12) })),
    calm: e => (e.clean ? [523, 659, 784, 1047] : [523, 659]).forEach((f, i) => tone(f, 0.2, { type: 'triangle', vol: 0.17, delay: i * 0.08 })),
    route: () => { noise(0.4, { freq: 700, vol: 0.4 }); },
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.4 + i * 0.22 })),
  };

  // 자작 루프 (0은 쉼표): 살금살금 걷는 숲
  const TUNE = [330, 0, 0, 392, 0, 0, 440, 0, 392, 0, 330, 0, 294, 0, 0, 0, 330, 0, 0, 392, 0, 0, 494, 0, 440, 0, 392, 0, 330, 0, 0, 0,
    523, 0, 0, 494, 0, 440, 0, 0, 392, 0, 440, 0, 330, 0, 0, 0, 294, 0, 330, 0, 392, 0, 370, 392, 330, 0, 0, 247, 330, 0, 0, 0];
  const BASS = [82, 0, 123, 0, 82, 0, 123, 110, 82, 0, 123, 0, 98, 0, 123, 0, 110, 0, 165, 0, 98, 0, 147, 0, 110, 0, 98, 0, 82, 0, 123, 0];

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
