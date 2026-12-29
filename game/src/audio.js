// Tiny synthesized sounds (Web Audio, no files): a stone's rumble, the click of
// a hit, brush noise while sweeping, and a small chime at the end of an end.
// Everything is created lazily on the first user gesture and can be muted.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let rumble = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function noiseBuffer(seconds) {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function click(strength) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(0.06);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1900;
    filter.Q.value = 1.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.min(0.9, 0.25 + strength * 0.3), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    src.connect(filter).connect(gain).connect(master);
    src.start(t);
    src.stop(t + 0.1);
  }

  function setRumble(speed, sweeping) {
    if (!ctx || muted) return;
    if (speed <= 0.05) {
      if (rumble) {
        rumble.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      }
      return;
    }
    if (!rumble) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(1.5);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(master);
      src.start();
      rumble = { src, gain, filter };
    }
    const base = Math.min(0.22, speed * 0.055);
    rumble.gain.gain.setTargetAtTime(sweeping ? base * 1.5 : base, ctx.currentTime, 0.06);
    rumble.filter.frequency.setTargetAtTime(sweeping ? 900 : 320, ctx.currentTime, 0.06);
  }

  function chime(win) {
    if (!ensure() || muted) return;
    const notes = win ? [523.25, 659.25, 783.99] : [392, 329.63, 261.63];
    notes.forEach((f, i) => {
      const t = ctx.currentTime + i * 0.13;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  return {
    click,
    chime,
    setRumble,
    unlock: ensure,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
