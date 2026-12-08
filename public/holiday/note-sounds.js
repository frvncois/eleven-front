/* =====================================================================
   Note sounds: eleven takes on the same little jingle (Jingle Bells,
   public domain), one per note on the card, each answering its note.
   Synthesised live with Web Audio, no files. A real recording can replace
   any take later: give that note a "sound" path in content.json.

   window.NoteSounds.play(recipe | url) -> Promise<seconds>
   window.NoteSounds.stop()
===================================================================== */
(() => {
  let A = null, master, verbIR, noiseBuf, current = null;

  /* iPhone: with the ring switch on silent, iOS mutes Web Audio (not media).
     Asking for a "playback" session (Safari 17+), or on older iOS playing a
     silent media element, makes the takes play like music, silent switch or not. */
  let silentEl = null;
  function playbackSession() {
    try { if (navigator.audioSession) { navigator.audioSession.type = 'playback'; return; } } catch (e) {}
    if (silentEl) return;
    // 0.1 s of silence as a WAV data URI, looped
    const n = 4410, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 44100, true); v.setUint32(28, 88200, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    silentEl = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
    silentEl.loop = true; silentEl.setAttribute('playsinline', '');
    silentEl.play().catch(() => {});
  }

  function init() {
    playbackSession();
    if (A) return;
    A = new (window.AudioContext || window.webkitAudioContext)();
    buildGraph();
  }

  /* master bus, noise and reverb for whatever context A is right now */
  function buildGraph() {
    const comp = A.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = .005; comp.release.value = .2;
    master = A.createGain(); master.gain.value = .9;
    master.connect(comp); comp.connect(A.destination);
    noiseBuf = A.createBuffer(1, A.sampleRate * 2, A.sampleRate);
    const n = noiseBuf.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    const len = Math.floor(A.sampleRate * 2.6);
    verbIR = A.createBuffer(2, len, A.sampleRate);
    for (let c = 0; c < 2; c++) { const ch = verbIR.getChannelData(c); for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  }

  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const rnd = (a, b) => a + Math.random() * (b - a);

  /* ---------------- voices ---------------- */
  function env(g, t, attack, peak, hold, rel) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setTargetAtTime(0, t + Math.max(attack, hold), rel);
  }
  function lead(bus, t, m, dur, o = {}) {
    const osc = A.createOscillator(), f = A.createBiquadFilter(), g = A.createGain();
    osc.type = o.type || 'triangle'; osc.frequency.value = hz(m); osc.detune.value = o.detune || 0;
    f.type = 'lowpass'; f.frequency.value = o.cut || 2000;
    env(g, t, o.attack ?? .01, o.gain ?? .2, dur * .9, o.rel ?? .08);
    osc.connect(f); f.connect(g); g.connect(bus);
    osc.start(t); osc.stop(t + dur + (o.rel ?? .08) * 6 + .1);
  }
  function bell(bus, t, m, gain = .2) {
    [[1, 1], [2.76, .45], [5.4, .22], [8.93, .1]].forEach(([k, a]) => {
      const osc = A.createOscillator(), g = A.createGain();
      osc.type = 'sine'; osc.frequency.value = hz(m) * k;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * a, t + .004);
      g.gain.setTargetAtTime(0, t + .004, .5 / k);
      osc.connect(g); g.connect(bus); osc.start(t); osc.stop(t + 3);
    });
  }
  function pluck(bus, t, m, gain = .25) {
    const osc = A.createOscillator(), f = A.createBiquadFilter(), g = A.createGain();
    osc.type = 'triangle'; osc.frequency.value = hz(m);
    f.type = 'lowpass'; f.frequency.setValueAtTime(4000, t); f.frequency.exponentialRampToValueAtTime(500, t + .3);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .004); g.gain.setTargetAtTime(0, t + .004, .18);
    osc.connect(f); f.connect(g); g.connect(bus); osc.start(t); osc.stop(t + 1.4);
  }
  function noiseHit(bus, t, { type = 'highpass', freq = 7000, q = .7, gain = .2, dur = .05 } = {}) {
    const src = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain();
    src.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(bus); src.start(t, rnd(0, 1)); src.stop(t + dur + .02);
  }
  function kick(bus, t, gain = .9) {
    const osc = A.createOscillator(), g = A.createGain();
    osc.frequency.setValueAtTime(150, t); osc.frequency.exponentialRampToValueAtTime(45, t + .12);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + .35);
    osc.connect(g); g.connect(bus); osc.start(t); osc.stop(t + .4);
  }
  const snare = (bus, t, gain = .35) => { noiseHit(bus, t, { type: 'bandpass', freq: 1800, q: .8, gain, dur: .16 }); lead(bus, t, 54, .05, { type: 'sine', gain: gain * .5, rel: .03 }); };
  const hat = (bus, t, gain = .12) => noiseHit(bus, t, { freq: 7500, gain, dur: .045 });
  const shaker = (bus, t, gain = .05) => noiseHit(bus, t, { freq: 5000, gain, dur: .07 });
  const sleigh = (bus, t, gain = .09) => { for (let i = 0; i < 3; i++) noiseHit(bus, t + rnd(0, .014), { type: 'bandpass', freq: rnd(6500, 9000), q: 5, gain, dur: .09 }); };
  function waves(bus, t, dur) {
    const src = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain();
    src.buffer = noiseBuf; src.loop = true; f.type = 'lowpass'; f.frequency.value = 600;
    g.gain.setValueAtTime(0, t);
    for (let k = 0; k < dur; k += 3.2) { g.gain.linearRampToValueAtTime(.16, t + k + 1.6); g.gain.linearRampToValueAtTime(.03, t + k + 3.2); }
    g.gain.linearRampToValueAtTime(0, t + dur + .5);
    src.connect(f); f.connect(g); g.connect(bus); src.start(t); src.stop(t + dur + .6);
  }
  function crackle(bus, t, dur) { for (let i = 0; i < dur * 9; i++) noiseHit(bus, t + rnd(0, dur), { freq: 6000, gain: rnd(.01, .035), dur: .012 }); }
  function subDrop(bus, t) {
    const osc = A.createOscillator(), g = A.createGain();
    osc.frequency.setValueAtTime(120, t); osc.frequency.exponentialRampToValueAtTime(32, t + .9);
    g.gain.setValueAtTime(.9, t); g.gain.exponentialRampToValueAtTime(.0001, t + 1.3);
    osc.connect(g); g.connect(bus); osc.start(t); osc.stop(t + 1.4);
  }
  function riser(bus, t, dur) {
    const src = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain();
    src.buffer = noiseBuf; f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(7000, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.18, t + dur);
    src.connect(f); f.connect(g); g.connect(bus); src.start(t); src.stop(t + dur);
  }
  function rewind(bus, t) {
    const src = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain();
    src.buffer = noiseBuf; f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(5000, t + .55);
    g.gain.setValueAtTime(.25, t); g.gain.linearRampToValueAtTime(0, t + .6);
    src.connect(f); f.connect(g); g.connect(bus); src.start(t); src.stop(t + .65);
    const osc = A.createOscillator(), og = A.createGain();
    osc.type = 'sawtooth'; osc.frequency.setValueAtTime(200, t); osc.frequency.exponentialRampToValueAtTime(1600, t + .55);
    og.gain.setValueAtTime(.05, t); og.gain.linearRampToValueAtTime(0, t + .6);
    osc.connect(og); og.connect(bus); osc.start(t); osc.stop(t + .65);
  }

  /* ---------------- the jingle (16 beats, C major) ---------------- */
  const MEL = [[0, 64, 1], [1, 64, 1], [2, 64, 2], [4, 64, 1], [5, 64, 1], [6, 64, 2], [8, 64, 1], [9, 67, 1], [10, 60, 1.5], [11.5, 62, .5], [12, 64, 4]];
  const MEL_MINOR = MEL.map(([b, m, d]) => [b, m === 64 ? 63 : m, d]);
  const BASS = [[0, 48, 4], [4, 48, 4], [8, 48, 2], [10, 43, 2], [12, 48, 4]];
  const C = [60, 64, 67], Cm = [60, 63, 67], G7 = [55, 59, 62, 65];
  const CHORDS = [[0, C, 8], [8, C, 2], [10, G7, 2], [12, C, 4]];
  const CHORDS_MINOR = [[0, Cm, 8], [8, Cm, 2], [10, G7, 2], [12, Cm, 4]];
  const BEATS = 16;
  const every = (step, from, to, fn) => { for (let b = from; b < to - 1e-6; b += step) fn(b); };

  /* each take: (bus, t0) -> length in seconds; send = reverb amount */
  const TAKES = {
    // V1 · Can it feel warmer?
    warm: { send: .2, play(bus, t0) {
      const b = 60 / 112, T = x => t0 + x * b;
      MEL.forEach(([x, m, d]) => lead(bus, T(x), m, d * b, { type: 'triangle', cut: 1600, gain: .22 }));
      BASS.forEach(([x, m, d]) => lead(bus, T(x), m, d * b, { type: 'sine', gain: .22, rel: .15 }));
      CHORDS.forEach(([x, ch, d]) => ch.forEach(m => lead(bus, T(x), m, d * b, { type: 'triangle', cut: 900, gain: .03, attack: .2, rel: .3 })));
      return BEATS * b + 1;
    } },
    // V2 · Can it feel more premium?
    premium: { send: .5, play(bus, t0) {
      const b = 60 / 100, T = x => t0 + x * b;
      MEL.forEach(([x, m]) => bell(bus, T(x), m + 12, .2));
      CHORDS.forEach(([x, ch, d]) => ch.forEach(m => lead(bus, T(x), m, d * b, { type: 'sawtooth', cut: 1100, gain: .04, attack: .5, rel: .5 })));
      BASS.forEach(([x, m, d]) => lead(bus, T(x), m, d * b, { type: 'sine', gain: .2, rel: .2 }));
      return BEATS * b + 2;
    } },
    // V3 · Can we hear the snow?
    snow: { send: .55, play(bus, t0) {
      const b = 60 / 92, T = x => t0 + x * b;
      MEL.forEach(([x, m]) => bell(bus, T(x), m + 24, .2));
      CHORDS.forEach(([x, ch, d]) => ch.forEach(m => lead(bus, T(x), m + 12, d * b, { type: 'sine', gain: .03, attack: .8, rel: .6 })));
      crackle(bus, t0, BEATS * b + 1);
      return BEATS * b + 2;
    } },
    // V4 · Can it have more energy?
    energy: { send: .1, play(bus, t0) {
      const b = 60 / 160, T = x => t0 + x * b;
      MEL.forEach(([x, m, d]) => lead(bus, T(x), m, d * b, { type: 'sawtooth', cut: 2600, gain: .12 }));
      BASS.forEach(([x, m, d]) => every(.5, x, x + d, y => lead(bus, T(y), m, .45 * b, { type: 'sawtooth', cut: 500, gain: .12, rel: .04 })));
      every(1, 0, BEATS, y => { kick(bus, T(y)); if (y % 2 === 1) snare(bus, T(y)); });
      every(.5, 0, BEATS, y => hat(bus, T(y)));
      return BEATS * b + .6;
    } },
    // V5 · Okay, a bit less energy.
    calmer: { send: .15, play(bus, t0) {
      const b = 60 / 128, T = x => t0 + x * b;
      MEL.forEach(([x, m, d]) => lead(bus, T(x), m, d * b, { type: 'triangle', cut: 1800, gain: .2 }));
      BASS.forEach(([x, m, d]) => lead(bus, T(x), m, d * b, { type: 'sine', gain: .2 }));
      every(2, 0, BEATS, y => kick(bus, T(y), .55));
      every(1, 0, BEATS, y => hat(bus, T(y + .5), .07));
      return BEATS * b + .8;
    } },
    // V6 · Can it feel more Christmas?
    christmas: { send: .3, play(bus, t0) {
      const b = 60 / 120, T = x => t0 + x * b;
      MEL.forEach(([x, m, d]) => { bell(bus, T(x), m + 12, .15); lead(bus, T(x), m, d * b, { type: 'triangle', gain: .1 }); });
      every(.5, 0, BEATS, y => sleigh(bus, T(y), y % 1 === 0 ? .1 : .06));
      BASS.forEach(([x, m, d]) => lead(bus, T(x), m, d * b, { type: 'sine', gain: .2 }));
      CHORDS.forEach(([x, ch, d]) => ch.forEach(m => lead(bus, T(x), m, d * b, { type: 'triangle', cut: 1200, gain: .03, attack: .1 })));
      return BEATS * b + 1.2;
    } },
    // V7 · Can it go viral?
    viral: { send: .15, play(bus, t0) {
      const b = 60 / 128, T = x => t0 + x * b;
      MEL.forEach(([x, m, d]) => lead(bus, T(x), m + 12, d * b, { type: 'square', cut: 2200, gain: .12 }));
      riser(bus, T(6), 2 * b);
      subDrop(bus, T(8));
      every(1, 8, BEATS, y => kick(bus, T(y), .8));
      every(.25, 8, BEATS, y => hat(bus, T(y), y % 1 === 0 ? .12 : .06));
      every(2, 9, BEATS, y => snare(bus, T(y), .3));
      return BEATS * b + 1;
    } },
    // V8 · Can the sound bigger?
    bigger: { send: .45, play(bus, t0) {
      const b = 60 / 108, T = x => t0 + x * b;
      MEL.forEach(([x, m, d]) => {
        lead(bus, T(x), m - 12, d * b, { type: 'sawtooth', cut: 3200, gain: .07 });
        lead(bus, T(x), m, d * b, { type: 'sawtooth', cut: 3200, gain: .08, detune: -8 });
        lead(bus, T(x), m, d * b, { type: 'sawtooth', cut: 3200, gain: .08, detune: 8 });
        lead(bus, T(x), m + 12, d * b, { type: 'sawtooth', cut: 3200, gain: .05 });
      });
      CHORDS.forEach(([x, ch, d]) => ch.forEach(m => lead(bus, T(x), m, d * b, { type: 'sawtooth', cut: 1400, gain: .05, attack: .1, rel: .4 })));
      BASS.forEach(([x, m, d]) => { lead(bus, T(x), m - 12, d * b, { type: 'sine', gain: .3 }); lead(bus, T(x), m, d * b, { type: 'sawtooth', cut: 300, gain: .1 }); });
      [0, 4, 8, 12].forEach(y => { kick(bus, T(y), 1); noiseHit(bus, T(y), { freq: 3000, gain: .08, dur: .9 }); });
      return BEATS * b + 2;
    } },
    // V9 · Can it feel more beachside?
    beach: { send: .25, play(bus, t0) {
      const b = 60 / 100, T = x => t0 + x * b;
      MEL.forEach(([x, m]) => pluck(bus, T(x), m + 12, .28));
      CHORDS.forEach(([x, ch, d]) => every(1, x, x + d, y => ch.forEach((m, i) => pluck(bus, T(y) + i * .025, m, .09))));
      BASS.forEach(([x, m, d]) => lead(bus, T(x), m, d * b, { type: 'sine', gain: .15 }));
      every(.5, 0, BEATS, y => shaker(bus, T(y), y % 1 === 0 ? .05 : .03));
      waves(bus, t0, BEATS * b + 1);
      return BEATS * b + 1.8;
    } },
    // V10 · Can we try it in a minor key?
    minor: { send: .45, play(bus, t0) {
      const b = 60 / 88, T = x => t0 + x * b;
      MEL_MINOR.forEach(([x, m, d]) => { lead(bus, T(x), m, d * b, { type: 'triangle', cut: 1400, gain: .2, attack: .03 }); bell(bus, T(x), m + 12, .05); });
      CHORDS_MINOR.forEach(([x, ch, d]) => ch.forEach(m => lead(bus, T(x), m, d * b, { type: 'sawtooth', cut: 900, gain: .04, attack: .4, rel: .5 })));
      BASS.forEach(([x, m, d]) => lead(bus, T(x), m, d * b, { type: 'sine', gain: .2 }));
      return BEATS * b + 2;
    } },
    // reel only: the opening sting (one bell chord and a sleigh shake)
    sting: { send: .5, play(bus, t0) {
      [72, 76, 79, 84].forEach((m, i) => bell(bus, t0 + i * .06, m, .14));
      every(.125, 0, 1.5, y => sleigh(bus, t0 + y * .5, .06));
      return 2.5;
    } },
    // V11 · Love it. Can we go back to v1?
    back: { send: .2, play(bus, t0) {
      rewind(bus, t0);
      return .7 + TAKES.warm.play(bus, t0 + .7);
    } },
  };

  /* ---------------- transport ---------------- */
  function stop() {
    if (!current) return;
    const c = current; current = null;
    if (c.el) { c.el.pause(); return; }
    c.out.gain.setTargetAtTime(0, A.currentTime, .03);
    setTimeout(() => c.out.disconnect(), 300);
  }
  async function play(take) {
    stop();
    if (/\.(mp3|m4a|wav|ogg|webm)$/i.test(take)) {          // a real recording
      const el = new Audio(take); current = { el };
      await el.play();   // resolves once it is playing, so the length is known
      return isFinite(el.duration) ? el.duration : 8;
    }
    init();
    if (A.state === 'suspended') await A.resume();
    const recipe = TAKES[take] || TAKES.warm;
    const out = A.createGain(), bus = A.createGain(), send = A.createGain(), verb = A.createConvolver();
    verb.buffer = verbIR; send.gain.value = recipe.send;
    bus.connect(out); bus.connect(send); send.connect(verb); verb.connect(out); out.connect(master);
    current = { out };
    return recipe.play(bus, A.currentTime + .05);
  }

  /* Offline mixdown for the reel: the same takes, cut to cues on one timeline.
     cue = { take, at, len, from = 0, fade = .15 }: the take starts `from` seconds
     before `at` (so a drop can land on the cut), is heard from `at` for `len`. */
  async function render(cues, total, rate = 48000) {
    const keep = { A, master, verbIR, noiseBuf };
    A = new OfflineAudioContext(2, Math.ceil(total * rate), rate);
    buildGraph();
    cues.forEach(({ take, at, len, from = 0, fade = .15 }) => {
      const recipe = TAKES[take];
      const out = A.createGain(), bus = A.createGain(), send = A.createGain(), verb = A.createConvolver();
      verb.buffer = verbIR; send.gain.value = recipe.send;
      bus.connect(out); bus.connect(send); send.connect(verb); verb.connect(out); out.connect(master);
      const g = out.gain, end = Math.min(at + len, total);
      g.setValueAtTime(0, 0); g.setValueAtTime(0, Math.max(0, at - .005)); g.linearRampToValueAtTime(1, at + .01);
      g.setValueAtTime(1, Math.max(at + .01, end - fade)); g.linearRampToValueAtTime(0, end);
      recipe.play(bus, Math.max(0, at - from));
    });
    const buf = await A.startRendering();
    ({ A, master, verbIR, noiseBuf } = keep);
    return buf;
  }

  window.NoteSounds = { play, stop, render, takes: TAKES };
})();
