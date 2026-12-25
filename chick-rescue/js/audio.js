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
  const VOICE = { normal: 1500, heavy: 850, fluff: 2100 };

  const SFX = {
    jump: e => { if (e.kind === 'bomb') tone(900, 0.5, { to: 350, type: 'square', vol: 0.05 }); else peep(VOICE[e.kind]); },
    bounce: e => {
      const low = e.kind === 'heavy' ? 0.6 : e.kind === 'fluff' ? 1.4 : 1;
      noise(0.08, { freq: 700 * low, vol: 0.4 });
      if (e.perfect) { // 뿅! 이어질수록 음이 올라간다
        const f = note(e.combo - 1);
        tone(170 * low, 0.24, { to: 720 * low, type: 'triangle', vol: 0.3 });
        tone(f, 0.2, { delay: 0.04, vol: 0.2, type: 'triangle' });
        tone(f * 2, 0.24, { delay: 0.08, vol: 0.12 });
        peep(VOICE[e.kind], { vol: 0.09, delay: 0.1 });
      } else tone(150 * low, 0.15, { to: 330 * low, type: 'triangle', vol: 0.26 });
    },
    rescue: () => { [784, 988, 1319].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.18, delay: i * 0.06 })); peep(1700, { delay: 0.2 }); peep(1900, { delay: 0.32 }); },
    star: () => [1319, 1568, 2093, 2637].forEach((f, i) => tone(f, 0.16, { vol: 0.15, delay: i * 0.045 })),
    boom: () => { noise(0.5, { freq: 420, vol: 1 }); tone(140, 0.45, { to: 38, vol: 0.45 }); },
    fizz: () => noise(0.3, { freq: 3500, vol: 0.16, type: 'highpass' }),
    miss: () => { noise(0.08, { freq: 400, vol: 0.5 }); tone(520, 0.4, { to: 190, type: 'triangle', vol: 0.24 }); peep(700, { delay: 0.3, dur: 0.18 }); },
    level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', delay: i * 0.08, vol: 0.2 })),
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.35 + i * 0.22 })),
  };

  // 자작 루프 (0은 쉼표): 씩씩하게 출동하는 행진곡
  const TUNE = [523, 0, 523, 587, 659, 0, 784, 0, 659, 0, 587, 0, 523, 0, 392, 0, 440, 0, 440, 523, 587, 0, 698, 0, 659, 587, 523, 494, 523, 0, 0, 0,
    784, 0, 659, 0, 784, 0, 659, 0, 880, 0, 784, 698, 659, 0, 0, 0, 698, 0, 587, 0, 698, 0, 587, 0, 659, 587, 523, 494, 523, 0, 0, 0];
  const BASS = [131, 196, 165, 196, 131, 196, 131, 196, 175, 220, 147, 196, 131, 196, 131, 0, 131, 196, 131, 196, 175, 220, 131, 196, 147, 220, 147, 196, 131, 196, 131, 0];

  function startMusic(rush) {
    stopMusic();
    step = 0;
    const tick = () => {
      const n = TUNE[step % TUNE.length];
      if (n) tone(n, 0.15, { type: 'triangle', vol: 0.06 });
      if (step % 2 === 0 && BASS[(step / 2) % BASS.length]) tone(BASS[(step / 2) % BASS.length], 0.24, { vol: 0.1 });
      if (step % 4 === 2) noise(0.04, { freq: 5000, vol: 0.07, type: 'highpass' });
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
