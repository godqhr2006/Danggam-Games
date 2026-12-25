// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  const CFG = {
    maxHp: 100, maxStamina: 100, bossHp: 20,
    regen: 45, regenDelay: 0.25,
    rollGain: 18, rollTime: 0.22,
    thrustCost: 7, thrustHitAt: 0.09, thrustTime: 0.3,
    guardDrain: 12, blockCost: 22,
    perfectWindow: 0.15, perfectCooldown: 0.35,
    bufferTime: 0.18,
    hurtTime: 0.4, openTime: 0.7, stunTime: 1.3,
    normalDamage: 0.25, openDamage: 1,
  };

  const ATTACKS = {
    slam:  { windup: 0.45, damage: 34, dodge: true,  block: false },
    sweep: { windup: 0.32, damage: 30, dodge: false, block: true },
    blob:  { windup: 0.42, damage: 24, dodge: true,  block: true },
  };

  function createGame(rng) {
    return {
      rng: rng || Math.random,
      time: 0,
      result: null, // 'win' | 'lose'
      events: [],
      hero: { hp: CFG.maxHp, stamina: CFG.maxStamina, lane: 0, action: 'idle', t: 0, rest: 0, guardHeld: false, dir: 0, buffer: null, freshGuard: false, exhausted: false, releasedAt: -9 },
      boss: { hp: CFG.bossHp, state: 'idle', t: 0, dur: 1, attack: null, target: 0, angry: false, chain: 0, last: null },
    };
  }

  function emit(g, type, data) { g.events.push(Object.assign({ type }, data)); }

  function spend(g, cost) {
    const h = g.hero;
    if (h.stamina < cost) { emit(g, 'tired'); return false; }
    h.stamina -= cost;
    h.rest = CFG.regenDelay;
    return true;
  }

  function setAction(h, action) { h.action = action; h.t = 0; }

  const busy = h => h.action === 'roll' || h.action === 'thrust' || h.action === 'hurt';

  function input(g, cmd) {
    const h = g.hero;
    if (g.result) return false;
    if (busy(h)) { h.buffer = { cmd, at: g.time }; return false; }
    h.freshGuard = false;
    if (cmd === 'left' || cmd === 'right') {
      h.stamina = Math.min(CFG.maxStamina, h.stamina + CFG.rollGain);
      h.dir = cmd === 'left' ? -1 : 1;
      h.lane += h.dir;
      setAction(h, 'roll');
      emit(g, 'roll');
      return true;
    }
    if (cmd === 'thrust') {
      if (!spend(g, CFG.thrustCost)) return false;
      setAction(h, 'thrust');
      h.struck = false;
      emit(g, 'thrust');
      return true;
    }
    return false;
  }

  function setGuard(g, held) {
    const h = g.hero;
    if (h.guardHeld && !held) h.releasedAt = g.time;
    // 방패를 연타해서는 완벽 방어가 안 나온다
    if (!h.guardHeld && held) h.freshGuard = g.time - h.releasedAt >= CFG.perfectCooldown;
    const pressed = !h.guardHeld && !!held;
    h.guardHeld = !!held;
    if (pressed) h.exhausted = false;
    // 찌르는 동작 중에 방패를 새로 누르면 바로 방어로 바꾼다
    if (pressed && !g.result && h.action === 'thrust' && h.stamina > 0) {
      h.buffer = null;
      setAction(h, 'guard');
    }
  }

  function startAttack(g) {
    const b = g.boss;
    const names = Object.keys(ATTACKS).filter(n => n !== b.last);
    b.attack = names[Math.floor(g.rng() * names.length) % names.length];
    b.last = b.attack;
    b.state = 'windup';
    b.t = 0;
    b.dur = ATTACKS[b.attack].windup * (b.angry ? 0.8 : 1) * (0.9 + g.rng() * 0.3);
    b.target = g.hero.lane; // 예고 시작 순간의 자리를 노린다
    emit(g, 'telegraph', { attack: b.attack });
  }

  function resolveAttack(g) {
    const b = g.boss, h = g.hero, a = ATTACKS[b.attack];
    emit(g, 'impact', { attack: b.attack, target: b.target });
    if (a.dodge && h.lane !== b.target) { emit(g, 'dodged'); return; }
    let damage = a.damage;
    if (a.block && h.action === 'guard') {
      if (h.freshGuard && h.t <= CFG.perfectWindow) {
        emit(g, 'perfect');
        return 'stun';
      }
      h.rest = CFG.regenDelay;
      if (h.stamina >= CFG.blockCost) {
        h.stamina -= CFG.blockCost;
        emit(g, 'block');
        return;
      }
      h.stamina = 0;
      damage = Math.round(damage / 2); // 방어가 깨짐
      emit(g, 'guardbreak');
    }
    h.hp = Math.max(0, h.hp - damage);
    h.buffer = null;
    h.freshGuard = false;
    setAction(h, 'hurt');
    emit(g, 'hurt', { damage });
    checkLose(g);
  }

  function checkLose(g) {
    if (g.hero.hp === 0) { g.result = 'lose'; emit(g, 'lose'); }
  }

  function strikeBoss(g) {
    const b = g.boss;
    const open = b.state === 'open';
    const damage = open ? CFG.openDamage : CFG.normalDamage;
    b.hp = Math.max(0, b.hp - damage);
    emit(g, 'bosshit', { damage, open });
    if (b.hp === 0) { g.result = 'win'; emit(g, 'win'); return; }
    if (!b.angry && b.hp <= CFG.bossHp / 2) { b.angry = true; emit(g, 'angry'); }
  }

  function updateHero(g, dt) {
    const h = g.hero;
    h.t += dt;
    if (h.action === 'roll' && h.t >= CFG.rollTime) setAction(h, 'idle');
    if (h.action === 'hurt' && h.t >= CFG.hurtTime) setAction(h, 'idle');
    if (h.action === 'thrust') {
      if (!h.struck && h.t >= CFG.thrustHitAt) { h.struck = true; strikeBoss(g); }
      if (h.t >= CFG.thrustTime) setAction(h, 'idle');
    }
    if (h.buffer && !busy(h)) {
      const { cmd, at } = h.buffer;
      h.buffer = null;
      if (g.time - at <= CFG.bufferTime) input(g, cmd);
    }
    if (h.action === 'idle' && h.guardHeld && !h.exhausted && h.stamina > 0) setAction(h, 'guard');
    if (h.action === 'guard') {
      if (h.stamina <= 0) h.exhausted = true;
      if (!h.guardHeld || h.exhausted) setAction(h, 'idle');
      else {
        h.stamina = Math.max(0, h.stamina - CFG.guardDrain * dt);
        h.rest = CFG.regenDelay;
      }
    }
    if (h.rest > 0) h.rest -= dt;
    else h.stamina = Math.min(CFG.maxStamina, h.stamina + CFG.regen * dt);
  }

  function updateBoss(g, dt) {
    const b = g.boss;
    b.t += dt;
    if (b.t < b.dur) return;
    if (b.state === 'idle') {
      if (g.rng() < (b.angry ? 0.65 : 0.3)) b.chain = b.angry && g.rng() < 0.4 ? 2 : 1;
      startAttack(g);
    } else if (b.state === 'windup') {
      const stunned = resolveAttack(g) === 'stun';
      b.t = 0;
      if (stunned) { b.chain = 0; b.state = 'open'; b.dur = CFG.stunTime; }
      else if (b.chain > 0) { b.state = 'recover'; b.dur = 0.6; }
      else { b.state = 'open'; b.dur = CFG.openTime; }
    } else if (b.state === 'recover') {
      b.chain -= 1;
      startAttack(g);
    } else {
      b.state = 'idle';
      b.t = 0;
      b.attack = null;
      b.dur = (b.angry ? 0.9 : 1.3) + g.rng() * 0.9;
    }
  }

  function update(g, dt) {
    if (g.result) return;
    g.time += dt;
    updateHero(g, dt);
    if (!g.result) updateBoss(g, dt);
  }

  const Logic = { CFG, ATTACKS, createGame, input, setGuard, update };
  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
  else root.Logic = Logic;
})(this);
