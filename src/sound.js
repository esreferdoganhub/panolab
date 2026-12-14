/* PanoLab — kısa, yerel Web Audio efektleri */
(function (root) {
  'use strict';
  const presets = {
    button: [1450, 0.035, 0.18, 0.12],
    breaker: [390, 0.095, 0.33, 0.14],
    relay: [790, 0.065, 0.30, 0.1],
    release: [580, 0.05, 0.18, 0.08],
    motor: [72, 0.24, 0.09, 0.6],
    stop: [48, 0.17, 0.07, 0.85],
    fault: [170, 0.21, 0.32, 0.5],
    horn: [450, 0.25, 0, 1.15]
  };
  let enabled = root.UI.store.get('sound', true);
  let context, output, noise;
  const previous = new WeakMap();

  function unlock() {
    if (!enabled) return;
    const Audio = root.AudioContext || root.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) {
        context = new Audio();
        output = context.createGain();
        output.gain.value = 0.24;
        output.connect(context.destination);
        noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.3), context.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch (_) { /* Ses desteği yoksa simülasyon çalışmaya devam eder. */ }
  }

  function play(name) {
    if (!enabled || context?.state !== 'running' || root.document.hidden) return;
    const [hz, length, grit, end] = presets[name];
    const start = context.currentTime;
    const envelope = (source, gain) => {
      if (!gain) return;
      const g = context.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.exponentialRampToValueAtTime(gain, start + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, start + length);
      source.connect(g);
      g.connect(output);
      source.onended = () => { source.disconnect(); g.disconnect(); };
      source.start(start);
      source.stop(start + length);
    };
    const tone = context.createOscillator();
    tone.type = name === 'horn' ? 'square' : 'triangle';
    tone.frequency.setValueAtTime(hz, start);
    tone.frequency.exponentialRampToValueAtTime(hz * end, start + length);
    envelope(tone, name === 'horn' ? 0.09 : 0.16);
    if (grit) {
      const transient = context.createBufferSource();
      transient.buffer = noise;
      envelope(transient, grit);
    }
  }

  function observe(owner, states) {
    const last = previous.get(owner);
    previous.set(owner, states);
    if (!last) return;
    const effects = new Set();
    for (const [key, on] of Object.entries(states)) {
      if (!!last[key] === !!on) continue;
      const kind = key.split(':')[0];
      if (kind === 'fault' || kind === 'horn') { if (on) effects.add(kind); }
      else if (kind === 'motor') effects.add(on ? 'motor' : 'stop');
      else if (kind === 'relay') effects.add(on ? 'relay' : 'release');
      else effects.add(kind);
    }
    if (effects.has('fault')) effects.delete('breaker');
    effects.forEach(play);
  }

  root.Sound = {
    play, observe, reset(owner) { previous.delete(owner); },
    init(button) {
      const sync = () => {
        button.textContent = enabled ? 'Ses açık' : 'Ses kapalı';
        button.setAttribute('aria-pressed', String(enabled));
      };
      button.disabled = !(root.AudioContext || root.webkitAudioContext);
      sync();
      root.document.addEventListener('pointerdown', unlock, { capture: true, passive: true });
      root.document.addEventListener('keydown', unlock, true);
      button.addEventListener('click', () => {
        enabled = !enabled;
        root.UI.store.set('sound', enabled);
        if (output) output.gain.value = enabled ? 0.24 : 0;
        if (enabled) unlock();
        sync();
      });
    }
  };
})(window);
