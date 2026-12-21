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
    // Crisp tiny brass jingle bell on a cat wand: shimmering high inharmonic metallic partials
    // plus tiny metal pea-clapper clicks across a lively multi-shake rhythm.
    const baseHz = between(2820, 3120);
    const strikes = [
      { at: 0.0, amp: 1.0, detune: 1.0 },
      { at: 0.13, amp: 0.86, detune: 1.018 },
      { at: 0.25, amp: 0.94, detune: 0.992 },
      { at: 0.44, amp: 0.78, detune: 1.011 },
      { at: 0.56, amp: 0.65, detune: 0.996 },
    ];
    const modes = [
      [1.0, 0.42, 16],
      [1.013, 0.34, 18],
      [1.565, 0.28, 24],
      [2.138, 0.22, 31],
      [2.764, 0.16, 40],
      [3.412, 0.11, 52],
    ];
    const clink = breath(rate, 7200);
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      let sample = 0;
      for (const s of strikes) {
        const dt = t - s.at;
        if (dt < 0 || dt > 0.34) continue;
        const attack = ease(dt / 0.0022);
        const w0 = tau * baseHz * s.detune;
        let ring = 0;
        for (const [ratio, gain, decay] of modes) {
          ring += gain * Math.exp(-decay * dt) * Math.sin(w0 * ratio * dt);
        }
        const peaClick = dt < 0.012 ? 0.38 * Math.exp(-260 * dt) * clink() : 0;
        sample += s.amp * attack * (ring + peaClick);
      }
      const tail = ease((data.length - 1 - i) / (0.04 * rate));
      data[i] = 0.095 * tail * Math.tanh(sample * 1.15);
    }
  }

  function bark(data, rate) {
    const air = breath(rate, 2100);
    const baseHz = between(240, 310);
    let phase = 0;
    // Two brisk, friendly barks ("woof-woof").
    for (let i = 0; i < data.length; i++) {
      const t = i / rate,
        x = i / (data.length - 1);
      const b1 = x < 0.44 ? x / 0.44 : -1;
      const b2 = x > 0.54 ? (x - 0.54) / 0.46 : -1;
      const u = b1 >= 0 ? b1 : b2;
      if (u < 0) {
        data[i] = 0;
        continue;
      }
      const hz = baseHz * (b2 >= 0 ? 1.07 : 1) * (1.28 - 0.46 * ease(u / 0.65));
      phase += (tau * hz) / rate;
      const tone =
        Math.sin(phase) +
        0.55 * Math.sin(2 * phase) +
        0.28 * Math.sin(3 * phase) +
        0.14 * Math.sin(4 * phase);
      const env = ease(u / 0.12) * Math.exp(-3.4 * Math.max(0, u - 0.18)) * ease((1 - u) / 0.18);
      data[i] = 0.115 * env * (tone + 0.18 * air());
    }
  }

  function pant(data, rate) {
    const air = breath(rate, 1800);
    const freq = between(3.6, 4.4);
    for (let i = 0; i < data.length; i++) {
      const t = i / rate,
        x = i / (data.length - 1);
      const pulse = Math.pow(0.5 - 0.5 * Math.cos(tau * freq * t), 1.6);
      const env = ease(x / 0.12) * ease((1 - x) / 0.22);
      data[i] = 0.085 * env * pulse * air();
    }
  }

  function dogPlay(data, rate) {
    const pitch = tau * between(1050, 1280);
    for (let i = 0; i < data.length; i++) {
      const t = i / rate,
        x = i / (data.length - 1);
      const chirp = pitch * t * (1 + 0.16 * Math.sin(tau * 3.5 * t));
      const env = ease(x / 0.08) * ease((1 - x) / 0.35) * (0.45 + 0.55 * Math.sin(tau * 2 * x) ** 2);
      data[i] = 0.06 * env * (Math.sin(chirp) + 0.25 * Math.sin(chirp * 2));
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
    if (!['meow', 'purr', 'play', 'bark', 'pant', 'dogPlay'].includes(kind)) return;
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
      const seconds = {
        purr: 1.38,
        meow: between(0.58, 0.72),
        play: 0.96,
        bark: 0.54,
        pant: 1.05,
        dogPlay: 0.46,
      }[kind];
      const buffer = context.createBuffer(1, Math.ceil(seconds * rate), rate);
      const synth = { purr, meow, play: bell, bark, pant, dogPlay }[kind];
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
