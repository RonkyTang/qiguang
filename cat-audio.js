function createCatAudio() {
  let context, active;
  const tau = 2 * Math.PI;
  const between = (a, b) => a + (b - a) * Math.random();

  function ease(x) {
    x = Math.max(0, Math.min(1, x));
    return x * x * (3 - 2 * x);
  }

  // A little filtered air behind the voiced sound, without a steady hiss.
  function breath(rate, cutoff) {
    const fast = 1 - Math.exp((-tau * cutoff) / rate);
    const slow = 1 - Math.exp((-tau * 320) / rate);
    let air = 0,
      low = 0;
    return () => {
      air += fast * (between(-1, 1) - air);
      low += slow * (air - low);
      return air - low;
    };
  }

  function meow(data, rate) {
    const pitch = between(0.94, 1.05),
      tremble = between(10, 14);
    const air = breath(rate, 2900);
    let phase = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate,
        x = i / (data.length - 1);
      const trill = Math.sin(tau * tremble * t + 0.6 * Math.sin(31 * t));
      const hz =
        365 + 196 * ease(x / 0.29) - 49 * ease((x - 0.3) / 0.32) - 185 * ease((x - 0.59) / 0.4);
      phase += (tau * pitch * (hz + 7 * trill + 2 * Math.sin(147 * t))) / rate;

      // Closed nasal onset, bright open vowel, then rounded, falling “ow”.
      const open = ease((x - 0.075) / 0.2) * ease((0.84 - x) / 0.38);
      const round = ease((x - 0.45) / 0.3);
      const tone =
        Math.sin(phase) +
        (0.14 + 0.28 * open + 0.21 * round) * Math.sin(2 * phase) +
        open *
          (0.32 * Math.sin(3 * phase) +
            0.11 * Math.sin(4 * phase) +
            0.085 * (1 - round) * Math.sin(5 * phase));
      const env = ease(x / 0.085) * (0.48 + 0.52 * open) * ease((1 - x) / 0.36);
      data[i] = 0.096 * env * (tone * (1 + 0.04 * trill) + 0.07 * air());
    }
  }

  function purr(data, rate) {
    const air = breath(rate, 1250),
      pulse = between(23, 26);
    let phase = 0,
      strength = 1;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate,
        x = i / (data.length - 1);
      const lung = Math.sin(tau * x);
      phase += (tau * (pulse + 1.4 * lung + 0.45 * Math.sin(33 * t))) / rate;
      if (phase >= tau) {
        phase -= tau;
        strength = between(0.8, 1.1);
      }
      // Soft throat pulses with a quieter turn between two breaths.
      const beat = 0.5 - 0.5 * Math.cos(phase);
      const rumble = Math.sin(3 * phase) + 0.48 * Math.sin(5 * phase) + 0.2 * Math.sin(8 * phase);
      const env = ease(x / 0.12) * ease((1 - x) / 0.22) * (0.45 + 0.55 * lung * lung);
      data[i] = 0.068 * env * (0.15 + beat * beat * strength) * (rumble + 0.95 * air());
    }
  }

  function bell(data, rate) {
    const pitch = tau * between(820, 900);
    for (let i = 0; i < data.length; i++) {
      const t = i / rate,
        phase = pitch * t;
      const tone =
        Math.sin(phase) +
        0.32 * Math.sin(phase * 1.007) +
        0.22 * Math.sin(phase * 2.28) * Math.exp(-12 * t);
      data[i] =
        0.05 *
        ease(t / 0.006) *
        ease((data.length - 1 - i) / (0.05 * rate)) *
        Math.exp(-10 * t) *
        tone;
    }
  }

  function onVisibility() {
    if (document.hidden) stop();
  }

  function stop() {
    const voice = active;
    if (!voice) return;
    active = null;
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', stop);
    if (!voice.source) return; // Still waiting for permission to resume.
    const { source, gain } = voice;
    if (document.hidden || context.state !== 'running') {
      gain.disconnect();
      source.stop();
    } else {
      const now = context.currentTime;
      gain.gain.setValueAtTime(1, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.012);
      source.stop(now + 0.012);
    }
  }

  async function play(kind) {
    if (kind !== 'meow' && kind !== 'purr' && kind !== 'play') return;
    if (typeof window === 'undefined' || document.hidden) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    stop();
    const voice = (active = {});
    try {
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pagehide', stop);
      if (!context || context.state === 'closed') context = new Audio();
      if (context.state !== 'running') await context.resume();
      if (voice !== active) return;
      const rate = context.sampleRate;
      const seconds = kind === 'purr' ? 1.38 : kind === 'meow' ? between(0.58, 0.72) : 0.43;
      const buffer = context.createBuffer(1, Math.ceil(seconds * rate), rate);
      const synth = kind === 'purr' ? purr : kind === 'meow' ? meow : bell;
      synth(buffer.getChannelData(0), rate);
      const source = context.createBufferSource(),
        gain = context.createGain();
      source.buffer = buffer;
      source.connect(gain);
      gain.connect(context.destination);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        voice.source = null;
        if (voice === active) stop();
      };
      source.start();
      voice.source = source;
      voice.gain = gain;
    } catch {
      if (voice === active) stop();
    }
  }

  return { play, stop };
}
