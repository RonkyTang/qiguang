const $ = (s) => document.querySelector(s),
  $$ = (s) => Array.from(document.querySelectorAll(s));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const icon = (k) =>
  `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i${k}"/></svg>`;
const escapeHTML = (t) =>
  String(t).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
$$('[data-ico]').forEach((i) => (i.outerHTML = icon(i.dataset.ico)));
let camera = null,
  values = [...defaults];
$('#glows').innerHTML = '<i></i>'.repeat(10);
function illuminate(dev, extras = null) {
  values = dev.slice();
  camera?.lighting(values, extras);
}
function useStill() {
  $('#staticNote').hidden = false;
  $('#staticNote').textContent = '静态预览 · 请开启图形加速以调光和旋转';
  $('#tags').disabled = true;
  $('#pins').hidden = true;
  const cv = $('#homePic'),
    image = new Image();
  image.onload = () => {
    cv.width = image.width;
    cv.height = image.height;
    $('#scene').style.aspectRatio = `${cv.width}/${cv.height}`;
    cv.getContext('2d').drawImage(image, 0, 0);
    cv.classList.add('loaded');
  };
  image.src = 'data:image/webp;base64,' + STILL;
}
/* Silk filaments on a rotating, lightly deformed sphere. */
(function () {
  const orb = $('#orb'),
    c = orb.getContext('2d');
  let last = -40, phase = 0;
  function draw(t) {
    if (!reduced) requestAnimationFrame(draw);
    if (t - last < 40 || document.hidden) return;
    const active = orb.parentElement.dataset.state !== 'idle';
    const speaking = typeof window.qiguangVoiceLevel === 'number' ? window.qiguangVoiceLevel : 0;
    phase += Math.min(100, t - last) * (active ? 0.00145 : speaking > 0.01 ? 0.00072 + speaking * 0.0014 : 0.00052);
    last = t;
    t = phase;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 280, 280);
    c.translate(140, 140);
    const zoom = active ? 1.2 + 0.045 * Math.sin(t * 5) : speaking > 0.01 ? 1.15 + 0.13 * speaking : 1.13;
    c.scale(zoom, zoom);
    let g = c.createRadialGradient(0, 0, 16, 0, 0, 130);
    g.addColorStop(0, 'rgba(154,124,244,.33)');
    g.addColorStop(0.65, 'rgba(126,107,238,.13)');
    g.addColorStop(1, 'rgba(91,102,255,0)');
    c.fillStyle = g;
    c.fillRect(-140, -140, 280, 280);
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) {
      let grad = c.createLinearGradient(-92, -48, 80, 80);
      grad.addColorStop(0, ['#7b6cff', '#877aff', '#7e6bff'][k]);
      grad.addColorStop(0.41, ['#cc93ff', '#fa8fcc', '#7679ff'][k]);
      grad.addColorStop(0.76, ['#a194ff', '#7e6ffa', '#6ca9ff'][k]);
      grad.addColorStop(1, '#73c7ff');
      c.strokeStyle = grad;
      c.lineWidth = 1.4;
      for (let j = 0; j < 50; j++) {
        let f = j / 49;
        c.beginPath();
        for (let i = 0; i <= 80; i++) {
          let a = (i * Math.PI) / 40,
            q = a + t * 0.4 + k * 2.09;
          let r =
            82 + 8 * Math.sin(2 * q + t) + 4 * Math.cos(3 * q - t) + 6 * Math.cos(2 * q + f * 3);
          let x = Math.cos(a) * r,
            y =
              Math.sin(a) * r * (0.19 + 0.72 * f) +
              Math.cos(a * 2 + t + k) * 18 * (1 - f) +
              8 * Math.sin(t * 1.74 + a + f * 3.7);
          const rot = t * 0.21 + k * 1.05 + 0.38;
          let X = x * Math.cos(rot) - y * Math.sin(rot),
            Y = x * Math.sin(rot) + y * Math.cos(rot);
          if (!i) c.moveTo(X, Y);
          else c.lineTo(X, Y);
        }
        c.closePath();
        c.globalAlpha = 0.066 + 0.105 * Math.pow(Math.cos(3.14159 * f), 6);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }
  draw(20);
})();
/* A small procedural electric-piano loop. Nothing is fetched or recorded. */
let ac = null,
  bus = null,
  beatTimer = null,
  beat = 0,
  musicDucked = false;
function musicDuck(on) {
  musicDucked = !!on;
  window.qiguangMusic?.duck?.(musicDucked);
  if (!ac || !bus) return;
  bus.gain.setTargetAtTime(musicDucked ? 0.11 : 0.41, ac.currentTime, musicDucked ? 0.06 : 0.14);
}
function unlock() {
  try {
    ac ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  } catch {}
}
function music(on) {
  if (!on || window.qiguangMusic?.isExternalActive?.()) {
    clearInterval(beatTimer);
    beatTimer = null;
    if (ac && bus) {
      const old = bus;
      old.gain.setTargetAtTime(0.00001, ac.currentTime, 0.055);
      setTimeout(() => old.disconnect(), 500);
    }
    bus = null;
    return;
  }
  if (beatTimer) return;
  unlock();
  if (!ac) return;
  bus = ac.createGain();
  bus.gain.value = musicDucked ? 0.11 : 0.41;
  bus.connect(ac.destination);
  const chords = [
      [48, 55, 59, 64],
      [45, 52, 55, 60],
      [41, 48, 52, 57],
      [43, 50, 55, 59],
    ],
    melody = [
      76, 0, 79, 0, 74, 72, 0, 0, 71, 0, 72, 76, 0, 0, 67, 0, 69, 0, 72, 0, 76, 74, 72, 0, 67, 0, 74,
      0, 71, 0, 69, 0,
    ];
  const note = (n, v, d, lag = 0, pan = 0) => {
    const t = ac.currentTime + lag;
    const out = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (out) {
      out.pan.value = pan;
      out.connect(bus);
    }
    const dest = out || bus;
    for (const [mult, amp] of [
      [1, 1],
      [2, 0.137],
      [3, 0.045],
    ]) {
      const o = ac.createOscillator(),
        g = ac.createGain();
      o.frequency.value = 440 * 2 ** ((n - 69) / 12) * mult;
      g.gain.setValueAtTime(0.00001, t);
      g.gain.exponentialRampToValueAtTime(v * amp, t + 0.026);
      g.gain.exponentialRampToValueAtTime(0.00001, t + d / Math.sqrt(mult));
      o.connect(g);
      g.connect(dest);
      o.start(t);
      o.stop(t + d + 0.02);
    }
  };
  const tick = () => {
    const chord = chords[Math.floor(beat / 8)];
    if (beat % 8 === 0) {
      chord.forEach((n, j) => note(n, 0.073, 4.6, 0.043 * j, j % 2 ? 0.34 : -0.34));
      note(chord[0] - 12, 0.088, 3.65, 0, 0);
    }
    if (beat % 8 === 4) note(chord[2], 0.049, 2.2, 0, -0.25);
    if (melody[beat]) note(melody[beat], 0.068, 2.48, 0, (beat % 4 < 2 ? 0.28 : -0.28));
    beat = (beat + 1) % 32;
  };
  beat = 0;
  tick();
  beatTimer = setInterval(tick, 410);
}
