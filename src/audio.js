/**
 * Procedural Web Audio API storm soundscape (zero external audio files).
 * Lazily initializes AudioContext on first user toggle() to satisfy browser autoplay policies.
 */

function createLoopingBrownNoiseBuffer(ctx, durationSec = 4.0) {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const fadeSamples = Math.floor(sampleRate * 0.25);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.024 * white) / 1.024;
      data[i] = lastOut * 3.4;
    }
    // Seamless loop crossfade between tail and head
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      data[i] = data[i] * t + data[tailIdx] * (1 - t);
    }
  }
  return buffer;
}

function createLoopingPinkNoiseBuffer(ctx, durationSec = 4.0) {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const fadeSamples = Math.floor(sampleRate * 0.2);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      // Blend crisp white sparkle for rain pelting water & wood
      data[i] = pink * 0.78 + white * 0.22;
    }
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      data[i] = data[i] * t + data[tailIdx] * (1 - t);
    }
  }
  return buffer;
}

export function createStormAudio() {
  let ctx = null;
  let enabled = false;
  let currentIntensity = 1.0;

  let masterGain = null;
  let oceanGain = null;
  let oceanFilter = null;
  let windGain = null;
  let windFilter = null;
  let rainGain = null;
  let rainFilter = null;

  let brownBuffer = null;
  let pinkBuffer = null;

  const activeSources = [];
  const activeTimers = new Set();

  function initGraph() {
    if (ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    ctx = new AudioCtx();
    brownBuffer = createLoopingBrownNoiseBuffer(ctx, 4.0);
    pinkBuffer = createLoopingPinkNoiseBuffer(ctx, 4.0);

    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.connect(ctx.destination);

    // --- 1. Ocean Roar (brown noise + modulated low-pass swell 180-520 Hz) ---
    const oceanSrc = ctx.createBufferSource();
    oceanSrc.buffer = brownBuffer;
    oceanSrc.loop = true;

    oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.setValueAtTime(340, ctx.currentTime);
    oceanFilter.Q.setValueAtTime(0.85, ctx.currentTime);

    const oceanSwellLfo = ctx.createOscillator();
    oceanSwellLfo.type = 'sine';
    oceanSwellLfo.frequency.setValueAtTime(0.11, ctx.currentTime);

    const oceanSwellDepth = ctx.createGain();
    oceanSwellDepth.gain.setValueAtTime(160, ctx.currentTime); // 340 +/- 160 => 180..500 Hz
    oceanSwellLfo.connect(oceanSwellDepth);
    oceanSwellDepth.connect(oceanFilter.frequency);

    oceanGain = ctx.createGain();
    oceanGain.gain.setValueAtTime(0.42, ctx.currentTime);

    oceanSrc.connect(oceanFilter);
    oceanFilter.connect(oceanGain);
    oceanGain.connect(masterGain);

    // --- 2. Howling Storm Wind (brown/pink blend + sweeping band-pass) ---
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = brownBuffer;
    windSrc.loop = true;

    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.setValueAtTime(520, ctx.currentTime);
    windFilter.Q.setValueAtTime(3.2, ctx.currentTime);

    const windSweepLfo = ctx.createOscillator();
    windSweepLfo.type = 'sine';
    windSweepLfo.frequency.setValueAtTime(0.17, ctx.currentTime);

    const windSweepDepth = ctx.createGain();
    windSweepDepth.gain.setValueAtTime(240, ctx.currentTime);
    windSweepLfo.connect(windSweepDepth);
    windSweepDepth.connect(windFilter.frequency);

    windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0.24, ctx.currentTime);

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);

    // --- 3. Heavy Storm Rain (pink/white noise + band-pass 1400-4500 Hz) ---
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = pinkBuffer;
    rainSrc.loop = true;

    rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.setValueAtTime(2750, ctx.currentTime);
    rainFilter.Q.setValueAtTime(0.72, ctx.currentTime);

    rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.22, ctx.currentTime);

    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(masterGain);

    oceanSrc.start();
    oceanSwellLfo.start();
    windSrc.start();
    windSweepLfo.start();
    rainSrc.start();

    activeSources.push(oceanSrc, oceanSwellLfo, windSrc, windSweepLfo, rainSrc);
    applyIntensity(currentIntensity);
    return true;
  }

  function applyIntensity(intensity) {
    if (!ctx || !oceanGain) return;
    const clamped = Math.max(0.15, Math.min(1.6, intensity));
    const now = ctx.currentTime;

    oceanGain.gain.setTargetAtTime(0.24 + clamped * 0.24, now, 0.35);
    oceanFilter.frequency.setTargetAtTime(240 + clamped * 110, now, 0.35);

    windGain.gain.setTargetAtTime(0.10 + clamped * 0.18, now, 0.35);
    windFilter.frequency.setTargetAtTime(380 + clamped * 180, now, 0.35);

    rainGain.gain.setTargetAtTime(0.08 + clamped * 0.17, now, 0.35);
    rainFilter.frequency.setTargetAtTime(2200 + clamped * 680, now, 0.35);
  }

  function toggle() {
    if (!enabled) {
      if (!initGraph()) return false;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      enabled = true;
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(0.85, now, 0.22);
      applyIntensity(currentIntensity);
    } else {
      enabled = false;
      if (ctx && masterGain) {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(0.0001, now, 0.18);
      }
    }
    return enabled;
  }

  function isEnabled() {
    return enabled;
  }

  function triggerThunder(intensity = 1.0) {
    if (!enabled || !ctx || !masterGain || !brownBuffer || !pinkBuffer) return;
    if (ctx.state === 'suspended') return;

    const clamped = Math.max(0.35, Math.min(1.5, intensity));
    // Speed-of-sound delay: stronger/closer strikes arrive sooner (0.35 - 1.1s)
    const delaySec = Math.max(0.35, Math.min(1.1, 1.05 - clamped * 0.42 + (Math.random() - 0.5) * 0.28));
    const delayMs = Math.round(delaySec * 1000);

    const timerId = setTimeout(() => {
      activeTimers.delete(timerId);
      if (!enabled || !ctx || ctx.state !== 'running') return;

      const now = ctx.currentTime;
      const rumbleDuration = 2.5 + Math.random() * 1.5;

      // 1. Sharp initial filtered crack
      const crackSrc = ctx.createBufferSource();
      crackSrc.buffer = pinkBuffer;
      crackSrc.loop = true;

      const crackFilter = ctx.createBiquadFilter();
      crackFilter.type = 'bandpass';
      crackFilter.frequency.setValueAtTime(1350 + Math.random() * 650, now);
      crackFilter.frequency.exponentialRampToValueAtTime(320, now + 0.32);
      crackFilter.Q.setValueAtTime(1.1, now);

      const crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime(0.001, now);
      crackGain.gain.linearRampToValueAtTime(0.55 * clamped, now + 0.025);
      crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

      crackSrc.connect(crackFilter);
      crackFilter.connect(crackGain);
      crackGain.connect(masterGain);

      crackSrc.start(now, Math.random() * 2.0);
      crackSrc.stop(now + 0.42);
      crackSrc.onended = () => {
        crackSrc.disconnect();
        crackFilter.disconnect();
        crackGain.disconnect();
      };

      // 2. Deep rolling sub-bass rumble (45-160 Hz decaying over 2.5-4.0s)
      const rumbleSrc = ctx.createBufferSource();
      rumbleSrc.buffer = brownBuffer;
      rumbleSrc.loop = true;

      const rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.setValueAtTime(155, now);
      rumbleFilter.frequency.exponentialRampToValueAtTime(48, now + rumbleDuration);
      rumbleFilter.Q.setValueAtTime(1.4, now);

      const rumbleGain = ctx.createGain();
      rumbleGain.gain.setValueAtTime(0.001, now);
      rumbleGain.gain.linearRampToValueAtTime(0.95 * clamped, now + 0.14);
      // Secondary rolling swell midway through the thunder decay
      rumbleGain.gain.linearRampToValueAtTime(0.42 * clamped, now + rumbleDuration * 0.36);
      rumbleGain.gain.linearRampToValueAtTime(0.62 * clamped, now + rumbleDuration * 0.52);
      rumbleGain.gain.exponentialRampToValueAtTime(0.001, now + rumbleDuration);

      rumbleSrc.connect(rumbleFilter);
      rumbleFilter.connect(rumbleGain);
      rumbleGain.connect(masterGain);

      rumbleSrc.start(now, Math.random() * 2.0);
      rumbleSrc.stop(now + rumbleDuration + 0.05);
      rumbleSrc.onended = () => {
        rumbleSrc.disconnect();
        rumbleFilter.disconnect();
        rumbleGain.disconnect();
      };
    }, delayMs);

    activeTimers.add(timerId);
  }

  function update(stormIntensity = 1.0) {
    currentIntensity = stormIntensity;
    if (enabled && ctx) {
      applyIntensity(stormIntensity);
    }
  }

  function dispose() {
    enabled = false;
    for (const id of activeTimers) {
      clearTimeout(id);
    }
    activeTimers.clear();

    for (const src of activeSources) {
      try {
        src.stop();
      } catch (_) {
        // Ignore already-stopped source errors
      }
      try {
        src.disconnect();
      } catch (_) {
        // Ignore disconnect errors
      }
    }
    activeSources.length = 0;

    if (masterGain) {
      try {
        masterGain.disconnect();
      } catch (_) {
        // Ignore
      }
      masterGain = null;
    }

    if (ctx) {
      const closing = ctx;
      ctx = null;
      closing.close().catch(() => {});
    }

    oceanGain = null;
    oceanFilter = null;
    windGain = null;
    windFilter = null;
    rainGain = null;
    rainFilter = null;
    brownBuffer = null;
    pinkBuffer = null;
  }

  return {
    toggle,
    isEnabled,
    triggerThunder,
    update,
    dispose,
  };
}
