/* Small synthesised sound effects; nothing to download. */
const Sound = (() => {
  'use strict';
  let ctx = null, on = true, noise = null;
  function ready() {
    if (!on) return false;
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return false;
      ctx = new A();
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx.state === 'running';
  }
  function env(vol, dur, t) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(ctx.destination);
    return g;
  }
  function tone(f, dur, vol, type = 'sine', to = f, delay = 0) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    o.connect(env(vol, dur, t)); o.start(t); o.stop(t + dur);
  }
  function hiss(f, dur, vol, type = 'lowpass', delay = 0) {
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), q = ctx.createBiquadFilter();
    s.buffer = noise; q.type = type; q.frequency.value = f; q.Q.value = 1;
    s.connect(q); q.connect(env(vol, dur, t)); s.start(t, Math.random() * 0.4, dur);
  }
  const FX = {
    step() { hiss(420, 0.09, 0.25); tone(120, 0.08, 0.12, 'sine', 70); },
    hoof() { for (const d of [0, 0.08, 0.2, 0.28]) { hiss(900, 0.05, 0.22, 'bandpass', d); tone(190, 0.05, 0.1, 'triangle', 90, d); } },
    grind() { hiss(180, 0.5, 0.4); },
    clang() { for (const f of [820, 1370, 2210, 3140]) tone(f, 0.5, 0.05, 'triangle', f * 0.99); hiss(3500, 0.08, 0.2, 'highpass'); },
    boom() { tone(110, 0.5, 0.4, 'sine', 35); hiss(700, 0.4, 0.4); },
    spell() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.45, 0.06, 'sine', f * 1.01, i * 0.06)); },
    fall() { hiss(500, 0.35, 0.3); tone(90, 0.25, 0.25, 'sine', 45); },
    check() { tone(294, 0.35, 0.09, 'sawtooth'); tone(294, 0.4, 0.09, 'sawtooth', 294, 0.18); },
    stone() { hiss(260, 1.6, 0.5); tone(70, 1.5, 0.3, 'sine', 30); },
    fanfare() { [[392, 0], [392, 0.16], [392, 0.32], [523, 0.48], [659, 0.8], [784, 1.1]].forEach(([f, d]) => { tone(f, 0.5, 0.08, 'sawtooth', f, d); tone(f * 1.5, 0.5, 0.03, 'sawtooth', f * 1.5, d); }); }
  };
  return {
    play(k) { try { if (ready()) FX[k](); } catch (e) { /* sound is optional */ } },
    unlock() { try { ready(); } catch (e) { /* sound is optional */ } },
    get on() { return on; }, set on(v) { on = v; }
  };
})();
