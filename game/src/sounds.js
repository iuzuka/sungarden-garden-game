// Tiny WebAudio bleeps for plant / water / harvest / coin / error.
// No audio files: every sound is a short oscillator envelope, created lazily
// on the first user gesture so browsers allow it.
export function createSounds() {
  let context = null;
  let muted = false;

  function ensureContext() {
    if (!context) {
      try {
        const AudioContext = window.AudioContext ?? window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = null;
      }
    }
    if (context && context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }

  /** Play one note: frequency, duration in seconds, waveform, volume. */
  function tone(freq, dur, type, vol, delay = 0) {
    if (muted) return;
    const ctx = ensureContext();
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(vol, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  const sounds = {
    plant: () => tone(320, 0.12, 'triangle', 0.12),
    water: () => { tone(520, 0.1, 'sine', 0.08); tone(660, 0.12, 'sine', 0.07, 0.08); },
    harvest: () => { tone(660, 0.1, 'triangle', 0.12); tone(880, 0.14, 'triangle', 0.12, 0.07); },
    coin: () => { tone(990, 0.09, 'square', 0.05); tone(1320, 0.16, 'square', 0.05, 0.07); },
    error: () => tone(160, 0.18, 'sawtooth', 0.06),
    win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'triangle', 0.1, i * 0.12)); },
  };

  return {
    ...sounds,
    setMuted(value) { muted = value; },
    isMuted() { return muted; },
    unlock() { ensureContext(); },
  };
}
