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
  const boo = (f, vol, delay = 0, dur = 0.3) => { tone(f, dur * 0.5, { to: f * 1.35, vol, delay }); tone(f * 1.35, dur * 0.6, { to: f * 0.9, vol: vol * 0.8, delay: delay + dur * 0.45 }); };
  const SFX = {
    spawn: () => tone(230, 0.07, { to: 180, type: 'triangle', vol: 0.1 }),
    send: e => {
      noise(0.1, { freq: 1700, vol: 0.28, type: 'highpass' });
      const f = note((e.combo - 1) % 10);
      tone(f, 0.16, { type: 'triangle', vol: 0.21, delay: 0.03 });
      if (e.fast) tone(f * 2, 0.12, { vol: 0.09, delay: 0.09 });
      if (e.both) [1319, 1760].forEach((q, i) => tone(q, 0.14, { vol: 0.12, delay: 0.08 + i * 0.06 }));
    },
    wrong: () => { tone(200, 0.3, { to: 130, type: 'square', vol: 0.11 }); noise(0.08, { freq: 600, vol: 0.7 }); boo(300, 0.12, 0.1, 0.4); },
    drop: () => { tone(620, 0.35, { to: 140, vol: 0.24 }); noise(0.12, { freq: 500, vol: 0.9, delay: 0.3 }); },
    rule: () => { [392, 494, 587].forEach((f, i) => tone(f, 0.2, { type: 'triangle', vol: 0.16, delay: 0.1 + i * 0.1 })); boo(700, 0.06, 0.45); },
    swap: () => { boo(420, 0.16, 0, 0.6); tone(300, 0.6, { to: 700, type: 'triangle', vol: 0.12 }); },
    peek: () => { noise(0.08, { freq: 2200, vol: 0.25, type: 'highpass' }); tone(700, 0.1, { to: 1100, vol: 0.1 }); },
    help: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.18, delay: i * 0.06 })); boo(880, 0.1, 0.3); },
    clear: e => (e.clean ? [523, 659, 784, 1047] : [523, 659]).forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.19, delay: 0.15 + i * 0.1 })),
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.5 + i * 0.22 })),
  };

  // 자작 루프 (0은 쉼표): 으스스하지만 귀여운 밤
  const TUNE = [440, 0, 523, 0, 659, 0, 622, 659, 523, 0, 440, 0, 415, 0, 494, 0, 440, 0, 523, 0, 587, 0, 554, 587, 494, 0, 415, 0, 440, 0, 0, 0,
    698, 0, 0, 659, 587, 0, 523, 0, 659, 0, 0, 587, 523, 0, 440, 0, 587, 0, 523, 0, 494, 0, 659, 0, 440, 0, 659, 0, 440, 0, 0, 0];
  const BASS = [110, 165, 220, 165, 110, 165, 104, 165, 110, 165, 147, 220, 104, 165, 110, 0, 147, 220, 147, 220, 131, 196, 110, 165, 147, 220, 104, 165, 110, 165, 110, 0];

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
