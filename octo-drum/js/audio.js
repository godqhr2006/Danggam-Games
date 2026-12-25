// WebAudio로 직접 만드는 효과음과 배경음 (외부 파일 없음)
(function () {
  'use strict';

  let ac = null, master = null, muted = false;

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

  // 북소리: 왼쪽은 낮게 둥, 오른쪽은 높게 딱
  function drum(side, vol = 1, delay = 0) {
    if (side !== 'R') { tone(150, 0.2, { to: 62, vol: 0.55 * vol, delay }); noise(0.04, { freq: 900, vol: 0.5 * vol, delay }); }
    if (side !== 'L') { tone(330, 0.12, { to: 190, type: 'triangle', vol: 0.4 * vol, delay }); noise(0.07, { freq: 2600, vol: 0.4 * vol, type: 'bandpass', delay }); }
  }
  const ding = (f, vol, delay = 0) => tone(f, 0.18, { type: 'triangle', vol, delay });
  const SFX = {
    drum: e => drum(e.side),
    call: null, // 부르는 박자는 beat()에서 미리 정확한 때에 맞춰 낸다
    hit: e => { if (e.rank === 'perfect') tone(1568, 0.07, { vol: 0.07 }); },
    miss: () => { tone(170, 0.16, { to: 110, type: 'square', vol: 0.08 }); },
    layer: () => [784, 988, 1175, 1568].forEach((f, i) => ding(f, 0.14, i * 0.05)),
    echo: () => [1047, 1319, 1568, 2093].forEach((f, i) => ding(f, 0.16, i * 0.06)),
    over: () => [440, 392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', delay: 0.2 + i * 0.22 })),
  };

  // 반주. 한 마디를 여덟 칸으로 나누고, 악기는 친구가 늘 때마다 하나씩 더한다
  const ROOT = [131, 110, 175, 98, 131, 110, 147, 98], MINOR = [0, 1, 0, 0, 0, 1, 1, 0]; // C Am F G C Am Dm G
  const TUNE = [[659, 0, 784, 659, 0, 523, 587, 659], [523, 0, 440, 523, 0, 659, 587, 523], [698, 0, 880, 698, 0, 523, 587, 698], [784, 0, 587, 0, 494, 587, 784, 0],
    [1047, 0, 784, 659, 0, 784, 880, 784], [880, 0, 659, 523, 0, 440, 523, 659], [698, 0, 587, 698, 0, 880, 784, 698], [587, 0, 494, 587, 784, 0, 0, 0]];
  function beat(i, bar, delay, len, layers, quiet) {
    if (!ac) return;
    delay = Math.max(0, delay);
    noise(0.03, { freq: i % 2 ? 7000 : 5000, vol: i % 2 ? 0.04 : 0.13, type: 'highpass', delay });
    if (i % 4 === 0) tone(110, 0.1, { to: 50, vol: 0.16, delay });
    if (quiet) return;
    const r = ROOT[bar], third = r * (MINOR[bar] ? 1.189 : 1.26), fifth = r * 1.5;
    if (layers >= 1 && [0, 3, 4, 6].includes(i)) tone(i === 6 ? fifth / 2 * 1 : r / 2 * (i === 3 ? 2 : 1), len * 1.5, { type: 'triangle', vol: 0.2, delay });
    if (layers >= 2 && i % 2) [r * 2, third * 2, fifth * 2].forEach(f => tone(f, len * 0.7, { type: 'triangle', vol: 0.035, delay }));
    if (layers >= 3 && TUNE[bar][i]) tone(TUNE[bar][i], len * 1.3, { type: 'square', vol: 0.028, delay });
    if (layers >= 4) tone([r * 4, third * 4, fifth * 4, r * 8][i % 4], len * 0.6, { vol: 0.045, delay });
    if (layers >= 5) { if (i % 4 === 2) noise(0.09, { freq: 1700, vol: 0.28, type: 'bandpass', delay }); if (TUNE[bar][i]) tone(TUNE[bar][i] * 2, len, { vol: 0.03, delay }); }
  }

  window.Sound = {
    init, beat, drum,
    // 소리가 실제로 나고 있을 때만 오디오 시계를 돌려준다
    now: () => (ac && ac.state === 'running' ? ac.currentTime : null),
    late: () => (ac ? Math.min(0.25, ac.outputLatency || ac.baseLatency || 0) : 0),
    play(e) { if (SFX[e.type]) SFX[e.type](e); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
  };
})();
