// WebAudio로 직접 만드는 효과음과 배경음 (외부 파일 없음)
(function () {
  'use strict';

  let ac = null, master = null, band = null, muted = false, timer = null, step = 0, next = 0;

  function init() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ac.destination);
      band = ac.createBiquadFilter(); // 공연 소리만 지나가는 길. 분위기가 나쁘면 먹먹해진다
      band.type = 'lowpass';
      band.frequency.value = 9000;
      band.connect(master);
    }
    if (ac.state === 'suspended') ac.resume();
  }

  function tone(freq, dur, { type = 'sine', to = freq, vol = 0.25, delay = 0, out = master } = {}) {
    if (!ac) return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // 짧은 노이즈: 쓱, 퍽
  function noise(dur, { freq = 1200, vol = 0.5, delay = 0, type = 'lowpass', out = master } = {}) {
    if (!ac) return;
    const t = ac.currentTime + delay, len = Math.ceil(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = ac.createBufferSource(), filter = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = buf;
    filter.type = type;
    filter.frequency.value = freq;
    g.gain.value = vol;
    src.connect(filter).connect(g).connect(out);
    src.start(t);
  }

  const ding = (f, vol, delay = 0) => tone(f, 0.18, { type: 'triangle', vol, delay });
  const SFX = {
    shoot: e => { noise(0.22, { freq: 2400, vol: 0.95 }); noise(0.3, { freq: 420, vol: 1.1 }); tone(230, 0.2, { to: 48, vol: 0.5 }); if (e.solo) tone(660, 0.12, { to: 1320, type: 'square', vol: 0.05 }); },
    pump: () => { [0.34, 0.52].forEach((d, i) => { noise(0.06, { freq: i ? 2600 : 1500, vol: 0.75, type: 'bandpass', delay: d }); tone(i ? 420 : 280, 0.05, { to: i ? 240 : 420, type: 'square', vol: 0.08, delay: d }); }); },
    ready: () => ding(1175, 0.09),
    click: () => tone(900, 0.03, { to: 500, type: 'square', vol: 0.05 }),
    hit: () => { tone(420, 0.1, { to: 1250, vol: 0.2, delay: 0.05 }); noise(0.05, { freq: 900, vol: 0.5, delay: 0.04 }); },
    crack: () => { noise(0.08, { freq: 1500, vol: 0.7 }); tone(240, 0.1, { to: 130, type: 'square', vol: 0.08 }); },
    multi: e => { for (let i = 0; i < Math.min(6, e.n); i++) ding([659, 784, 988, 1175, 1319, 1568][i], 0.15, 0.06 + i * 0.045); },
    fan: () => { tone(620, 0.3, { to: 240, type: 'triangle', vol: 0.25 }); tone(500, 0.3, { to: 190, type: 'triangle', vol: 0.15, delay: 0.12 }); },
    member: () => { tone(300, 0.45, { to: 90, type: 'sawtooth', vol: 0.16 }); [233, 247, 262].forEach(f => tone(f, 0.35, { type: 'square', vol: 0.05 })); },
    tell: () => { ding(880, 0.08); ding(1109, 0.08, 0.08); },
    climb: () => { [700, 930].forEach((f, i) => tone(f, 0.09, { type: 'square', vol: 0.06, delay: i * 0.1 })); },
    steal: () => { tone(1900, 0.5, { to: 2500, type: 'sawtooth', vol: 0.05 }); tone(200, 0.4, { to: 90, type: 'square', vol: 0.12 }); },
    spread: () => tone(210, 0.3, { to: 150, type: 'sawtooth', vol: 0.07 }),
    tomato: () => { noise(0.12, { freq: 700, vol: 0.8, delay: 0.38 }); tone(500, 0.35, { to: 900, vol: 0.06 }); },
    sign: () => tone(180, 0.25, { to: 120, type: 'square', vol: 0.07 }),
    solo: () => [392, 494, 587, 784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.22, { type: 'sawtooth', vol: 0.08, delay: i * 0.05 })),
    clear: () => { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => ding(f, 0.2, i * 0.08)); noise(1.4, { freq: 2600, vol: 0.35, type: 'bandpass', delay: 0.2 }); },
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.2 + i * 0.22 })),
  };

  // 직접 만든 록. 악기마다 따로여서 멤버가 삐치면 그 소리만 빠진다. 한 마디는 여덟 칸
  const ROOT = [[82, 82, 98, 110], [110, 87, 131, 98], [98, 147, 82, 131], [73, 110, 98, 87]];
  const RIFF = [[1, 0, 1, 1, 0, 1, 1, 0], [1, 1, 0, 1, 1, 0, 1, 1], [1, 0, 0, 1, 1, 0, 1, 1]];
  const LINE = [[4, 0, 6, 0, 8, 0, 6, 4], [8, 8, 0, 6, 0, 4, 6, 0], [3, 0, 4, 6, 0, 8, 0, 9], [8, 0, 6, 0, 4, 3, 4, 0]];
  const PENTA = [1, 1, 1.189, 1.335, 1.498, 1.682, 1.782, 2, 2, 2.378];
  const beatLen = s => 60 / Math.min(190, 132 + s.lv * 4) / 2 / (s.solo ? 1.12 : 1);
  function play8(i, s, at) {
    const delay = Math.max(0, at - ac.currentTime), bar = Math.floor(i / 8), n = i % 8, song = (s.lv - 1) % 4, r = ROOT[song][bar % 4], len = beatLen(s), out = band;
    if (n % 4 === 0 || (n === 5 && bar % 2)) tone(130, 0.13, { to: 45, vol: 0.4, delay, out });
    if (n % 4 === 2) { noise(0.12, { freq: 1800, vol: 0.42, type: 'bandpass', delay, out }); tone(200, 0.08, { to: 130, vol: 0.12, delay, out }); }
    noise(0.03, { freq: 7000, vol: n % 2 ? 0.07 : 0.12, type: 'highpass', delay, out });
    if (!s.off.bass) tone(r, len * 0.9, { type: 'triangle', vol: 0.3, delay, out });
    if (!s.off.guitar && RIFF[song % 3][n]) [r * 2, r * 3, r * 4].forEach((f, k) => tone(f * (1 + k * 0.003), len * 1.1, { type: 'sawtooth', vol: 0.034, delay, out }));
    // 건반: 엇박에 콩콩 화음, 마디 끝에는 또르르
    if (n % 2 || n === 0) [4, 5, 6].forEach(k => tone(r * k, len * 0.8, { type: 'triangle', vol: 0.05, delay, out }));
    if (bar % 4 === 3) tone(ROOT[song][0] * 8 * PENTA[1 + n], len * 1.2, { type: 'triangle', vol: 0.09, delay, out });
    const q = LINE[(bar + song) % 4][n];
    if (!s.off.vocal && bar % 4 !== 3 && q) tone(ROOT[song][0] * 4 * PENTA[q], len * 1.5, { type: 'square', vol: 0.032, delay, out });
    if (s.solo) tone(ROOT[song][0] * 8 * PENTA[[1, 3, 4, 6, 8, 6, 4, 9][(n * 3 + bar) % 8]], len * 0.8, { type: 'sawtooth', vol: 0.04, delay, out });
  }
  function startMusic(state) {
    stopMusic();
    if (!ac) return;
    next = ac.currentTime + 0.08;
    const tick = () => {
      const s = state();
      band.frequency.setTargetAtTime(900 + Math.pow(s.mood, 0.8) * 8500, ac.currentTime, 0.2);
      if (next < ac.currentTime - 0.3) next = ac.currentTime + 0.05; // 멈췄다 돌아오면 밀린 박자를 몰아 치지 않는다
      while (next < ac.currentTime + 0.12) { play8(step++, s, next); next += beatLen(s); }
      timer = setTimeout(tick, 30);
    };
    tick();
  }
  function stopMusic() { clearTimeout(timer); timer = null; }

  window.Sound = {
    init, startMusic, stopMusic,
    rewind() { step = 0; },
    play(e) { if (SFX[e.type]) SFX[e.type](e); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
  };
})();
