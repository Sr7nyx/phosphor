/* ============================================================
   SOUND
   Off until asked for. Everything is generated here: no audio
   files, no requests, nothing stored.

   What you hear is the beam. Where the line on screen is
   jagged, its pitch wanders and it sits in static; as the
   signal cleans up the two halves of the tone pull into
   tune, a chord fills in above it, and by the last room it
   is one steady note.

   engine(ctx, out) builds the instrument and only ever
   schedules against times it is given, so the same code can
   be rendered offline and measured.
   ============================================================ */
(function () {
  'use strict';

  var ROOT = 110;                                     // A2: low, but still there on laptop speakers
  var CHORD = [[1.5, 0.30, 0.050], [2.5, 0.62, 0.040], [3, 0.80, 0.030], [4, 0.93, 0.026]];   // ratio, clean level it enters at, gain
  var STEP = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];          // chapters climb a pentatonic

  function engine(ctx, out) {
    var sr = ctx.sampleRate;
    function gain(v, to) { var g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
    function filt(type, f, q, to) { var b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; }
    function osc(type, f, to) { var o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(0); return o; }
    function buf(sec, fill) { var b = ctx.createBuffer(1, Math.floor(sr * sec), sr); fill(b.getChannelData(0)); return b; }
    function loop(b, to) { var s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(0); return s; }

    /* raw material */
    var hissB = buf(5, function (d) { for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    // a slow random walk with its ends joined: bends the beam's pitch the way the line bends
    var walkB = buf(7, function (d) {
      var n = 90, k = [], i; for (i = 0; i < n; i++) k.push(Math.random() * 2 - 1);
      for (i = 0; i < d.length; i++) { var p = i / d.length * n, a = Math.floor(p), f = p - a; f = f * f * (3 - 2 * f); d[i] = k[a] * (1 - f) + k[(a + 1) % n] * f; }
    });
    var crackB = buf(6, function (d) {
      for (var c = 0; c < 80; c++) {
        var at = Math.floor(Math.random() * (d.length - 400)), a = Math.pow(Math.random(), 2.2) * (Math.random() < 0.5 ? -1 : 1);
        for (var i = 0; i < 160; i++) d[at + i] += a * Math.exp(-i / 22);
      }
    });

    /* mix */
    var limit = ctx.createDynamicsCompressor(); limit.threshold.value = -16; limit.ratio.value = 8; limit.attack.value = 0.004; limit.release.value = 0.2; limit.connect(out);
    var duck = gain(1, limit), fx = gain(1, limit);

    /* the beam: two halves of one tone, pulled apart by the noise */
    var warm = filt('lowpass', 700, 0.4, duck), body = gain(0.05, warm), over = gain(0.05, warm), pure = gain(0, duck);
    var a = osc('triangle', ROOT, body), b = osc('triangle', ROOT, gain(0.45, body)), c = osc('sine', ROOT * 2, over);
    // the second half is the quieter one, so once they agree they can never cancel
    osc('sine', ROOT * 2, pure);
    var bend = gain(0); loop(walkB, bend); bend.connect(a.detune); bend.connect(c.detune);
    var bendB = gain(0); bend.connect(bendB); bendB.connect(b.detune); bendB.gain.value = -0.7;

    /* static: air, a tuned band around the beam, and crackle */
    var air = gain(0, duck), tuned = gain(0, duck), crack = gain(0, duck);
    var airF = filt('bandpass', 2300, 0.45, air), tunF = filt('bandpass', ROOT * 4, 5, tuned), crF = filt('highpass', 900, 0.5, crack);
    var h = loop(hissB, airF); h.connect(tunF); loop(crackB, crF);

    /* the chord that the clean signal earns */
    var chord = CHORD.map(function (k, i) {
      var g = gain(0, duck), sway = gain(1, g); osc('sine', ROOT * k[0], sway);
      var lfo = gain(0.22, sway.gain); osc('sine', 0.05 + i * 0.023, lfo);
      return g;
    });

    function to(p, v, at, tc) { p.setTargetAtTime(v, at, tc); }

    return {
      /* n: 1 full static .. 0 clean.  v: scroll speed 0..1.  d: duck 0..1 */
      set: function (n, v, d, at) {
        var clean = 1 - n;
        to(bend.gain, 150 * n * n, at, 0.15);
        to(b.detune, 16 * n, at, 0.15);
        to(warm.frequency, 480 + 500 * clean + 900 * v, at, 0.12);
        to(body.gain, 0.060 + 0.020 * clean, at, 0.2); to(over.gain, 0.050 * n + 0.012, at, 0.2); to(pure.gain, 0.050 * clean * clean, at, 0.3);
        to(air.gain, 0.095 * Math.pow(n, 1.5) + 0.016 * v, at, 0.12);
        to(tuned.gain, 0.24 * n, at, 0.15);
        to(crack.gain, 0.36 * Math.pow(n, 1.3), at, 0.2);
        chord.forEach(function (g, i) { to(g.gain, CHORD[i][2] * Math.max(0, Math.min(1, (clean - CHORD[i][1]) / 0.12)), at, 0.5); });
        to(duck.gain, 1 - 0.72 * d, at, 0.25);
      },
      /* through the glass: a relay closes and the air of the next room comes in */
      cross: function (v, back, at) {
        var s = ctx.createBufferSource(), g = gain(0, fx), f = filt('bandpass', 260, 0.9, g), k = 0.15 + 0.13 * v;
        s.buffer = hissB; s.connect(f); s.start(at, Math.random() * 3); s.stop(at + 1.3);
        f.frequency.setValueAtTime(back ? 1300 : 260, at);
        f.frequency.exponentialRampToValueAtTime(back ? 420 : 1700, at + 0.32);
        f.frequency.exponentialRampToValueAtTime(back ? 200 : 380, at + 1.2);
        g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(k, at + 0.24); g.gain.exponentialRampToValueAtTime(0.0001, at + 1.25);
        [[150, 62, 0.13, 0.34], [420, 190, 0.05, 0.09]].forEach(function (q) {
          var o = ctx.createOscillator(), e = gain(0, fx); o.connect(e);
          o.frequency.setValueAtTime(q[0], at + 0.2); o.frequency.exponentialRampToValueAtTime(q[1], at + 0.2 + q[3]);
          e.gain.setValueAtTime(0.0001, at + 0.2); e.gain.exponentialRampToValueAtTime(q[2], at + 0.208); e.gain.exponentialRampToValueAtTime(0.0001, at + 0.2 + q[3]);
          o.start(at + 0.2); o.stop(at + 0.25 + q[3]);
        });
      },
      /* a dated gate goes by */
      gate: function (k, at) {
        var fq = ROOT * 4 * STEP[k % 5] * (k > 4 ? 2 : 1);
        [[1, 0.034, 0.9], [2.01, 0.010, 0.4]].forEach(function (q) {
          var o = ctx.createOscillator(), e = gain(0, fx); o.frequency.value = fq * q[0]; o.connect(e);
          e.gain.setValueAtTime(0.0001, at); e.gain.exponentialRampToValueAtTime(q[1], at + 0.012); e.gain.exponentialRampToValueAtTime(0.0001, at + q[2]);
          o.start(at); o.stop(at + q[2] + 0.05);
        });
      },
      /* degauss: the coil's mains thrum, dying away */
      thrum: function (at) {
        var g = gain(0, fx), f = filt('lowpass', 420, 0.8, g), o = ctx.createOscillator(); o.type = 'sawtooth'; o.connect(f);
        o.frequency.setValueAtTime(100, at); o.frequency.linearRampToValueAtTime(92, at + 0.9);
        g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.12, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
        o.start(at); o.stop(at + 0.95);
      }
    };
  }

  window.PHSound = function (env) {
    var FIELD = env.FIELD, btn = document.getElementById('snd'), AC = window.AudioContext || window.webkitAudioContext;
    if (!btn || !AC) return;
    btn.hidden = false;
    var word = btn.querySelector('b'), ctx = null, master, E, on = false, timer = 0, room = null, reach = null, lastCross = 0, nap = 0;

    // without WebGL there is no camera, so the page's own position stands in
    function signal() {
      var s = FIELD.signal && FIELD.signal(); if (s) return s;
      var p = Math.max(0, Math.min(1, pageYOffset / Math.max(1, document.documentElement.scrollHeight - innerHeight)));
      return { n: Math.pow(1 - p, 1.6), v: 0, room: null, reach: null };
    }
    function poll() {
      var s = signal(), at = ctx.currentTime + 0.01;
      E.set(s.n, s.v, document.documentElement.classList.contains('case-open') ? 1 : 0, at);
      var room0 = room;
      if (room !== null && s.room !== null && s.room !== room && at - lastCross > 0.4) { E.cross(s.v, s.room < room, at); lastCross = at; }
      // chapters ring going forward, one at a time
      if (reach !== null && s.reach !== null && s.room === room0 && s.reach > reach && s.reach < s.gates && s.v < 0.75) E.gate(s.reach, at);
      room = s.room; reach = s.reach;
    }
    function run() { clearInterval(timer); room = reach = null; poll(); timer = setInterval(poll, 50); }
    function level(v, tc) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(v, ctx.currentTime, tc); }
    function rest(ms) { clearInterval(timer); clearTimeout(nap); nap = setTimeout(function () { ctx.suspend(); }, ms); }

    function set(v) {
      on = v;
      btn.setAttribute('aria-pressed', String(on)); word.textContent = on ? 'on' : 'off';
      if (on) {
        clearTimeout(nap);
        if (!ctx) { ctx = new AC(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination); E = engine(ctx, master); }
        ctx.resume(); run(); level(0.85, 0.5);
      } else if (ctx) { level(0, 0.09); rest(600); }
    }
    btn.addEventListener('click', function () { set(!on); });
    addEventListener('keydown', function (e) {
      var t = e.target;
      if (e.key !== 'm' && e.key !== 'M' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      set(!on);
    });
    // never play to a tab nobody is looking at
    document.addEventListener('visibilitychange', function () {
      if (!on || !ctx) return;
      if (document.hidden) { level(0, 0.05); rest(300); } else { clearTimeout(nap); ctx.resume(); run(); level(0.85, 0.4); }
    });
    var dg = FIELD.degauss;
    FIELD.degauss = function () { if (dg) dg.apply(this, arguments); if (on && ctx) E.thrum(ctx.currentTime + 0.01); };
  };
  window.PHSound.engine = engine;
})();
