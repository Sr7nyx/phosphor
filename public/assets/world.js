/* ==========================================================
   PHOSPHOR - WORLD
   ----------------------------------------------------------
   Real 3D, drawn only in light, the way a vector-beam monitor
   draws: lines and points with true depth, and black faces
   that hide what is behind them. No models, no downloads.

   One beam - the signal - runs through every channel. It
   leaves the hero tangled and noisy and arrives at contact
   clean. Each channel is a room built from the page's own
   content, and the door to the next room is a screen: the
   camera flies into the picture.

   rooms   0 calibration   the knot, over rough terrain
           1 findings      one tower per register entry, by severity
           2 capabilities  one cluster per group, one node per skill
           3 story         one gate per chapter
           4 recon         a radar table
           5 replay        one strand per entry through four stages, driven by the player
           6 contact       the same terrain, gone calm
   ========================================================== */
window.PHWorld = function (env) {
  'use strict';
  var gsap = env.gsap, ST = env.ST, G_OK = env.G_OK, MOTION = env.MOTION, REDUCE = env.REDUCE,
      COARSE = env.COARSE, DATA = env.DATA, FIELD = env.FIELD;
  var cv = document.getElementById('field');
  if (!cv) return;
  var gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return;

  /* ---------- geometry -------------------------------------
     A room is three lists in its own space: the door you came
     through is z = 0 and forward is -z.
       line   a xyz, b xyz | light, width, phase, group | pivot xyz, spin
       point  xyz          | light, size,  phase, group | pivot xyz, spin
       face   xyz triangles, black
     --------------------------------------------------------- */
  function Room() { this.l = []; this.p = []; this.f = []; }
  Room.prototype.line = function (a, b, i, w, ph, g, pv) {
    pv = pv || [0, 0, 0, 0];
    this.l.push(a[0], a[1], a[2], b[0], b[1], b[2], i, w || 0.012, ph || 0, g === undefined ? -1 : g, pv[0], pv[1], pv[2], pv[3]);
  };
  Room.prototype.path = function (pts, i, w, ph, g, pv) {
    for (var k = 0; k < pts.length - 1; k++) this.line(pts[k], pts[k + 1], i, w, ph, g, pv);
  };
  Room.prototype.dot = function (a, i, s, ph, g, pv) {
    pv = pv || [0, 0, 0, 0];
    this.p.push(a[0], a[1], a[2], i, s || 0.05, ph || 0, g === undefined ? -1 : g, pv[0], pv[1], pv[2], pv[3]);
  };
  Room.prototype.quad = function (a, b, c, d) {
    this.f.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
  };

  // stroke lettering on a 4 x 6 grid, as vector terminals drew it
  var GLYPH = { A: '0004264440|0242', B: '00063645443303|3342413000', C: '46060040', D: '00062644422000', E: '46060040|0333', F: '460600|0333', G: '460600404323',
    H: '0006|4046|0343', I: '1030|2026|1636', J: '46411001', K: '0006|460340', L: '060040', M: '0006234640', N: '00064046', O: '0006464000', P: '0006464303',
    Q: '0006464000|2240', R: '0006464303|2340', S: '460603434000', T: '0646|2620', U: '06004046', V: '062046', W: '0600234046', X: '0046|0640', Y: '062346|2320', Z: '06460040',
    '0': '000646400046', '1': '162620|1030', '2': '064643030040', '3': '06464000|0343', '4': '060343|4640', '5': '460603434000', '6': '460600404303', '7': '064620',
    '8': '0006464000|0343', '9': '430306464000', '-': '1333', '.': '2021', '>': '064300', '/': '0046', '_': '0040' };
  Room.prototype.text = function (str, x, y, z, h, i, g, pv) {
    var u = h / 6, self = this; str = String(str).toUpperCase();
    for (var n = 0; n < str.length; n++) {
      var G = GLYPH[str.charAt(n)]; if (!G) continue;
      G.split('|').forEach(function (s) {
        var pts = [];
        for (var k = 0; k + 1 < s.length; k += 2) pts.push([x + (n * 6 + +s.charAt(k)) * u, y + +s.charAt(k + 1) * u, z]);
        self.path(pts, i, h * 0.045, 0, g, pv);
      });
    }
  };
  var seed = 7;
  function R() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  function dust(room, n, len, i) {
    for (var k = 0; k < n; k++) room.dot([(R() - 0.5) * 26, (R() - 0.42) * 14, -R() * len], i * (0.3 + R() * 0.7), 0.012 + R() * 0.02, R() * 6.28);
  }
  function ringPts(n, r, x, y, z) {
    var o = []; for (var k = 0; k <= n; k++) { var a = k / n * 6.28319; o.push([x + Math.cos(a) * r, y + Math.sin(a) * r, z]); } return o;
  }

  var LEN = 40;                                   // door to door
  var DOOR = { w: 3.7, h: 2.3 };
  var rooms = [], k, a;

  /* 0 calibration: the reticle the knot is held in (the terrain is drawn separately) */
  var KN = [0, 0.95, -8.2];
  (function () {
    var r = new Room();
    r.path(ringPts(96, 2.75, KN[0], KN[1], KN[2]), 0.42, 0.012);
    r.path(ringPts(72, 1.75, KN[0], KN[1], KN[2]), 0.10, 0.008);
    for (k = 0; k < 72; k++) {
      a = k / 72 * 6.28319; var q = k % 6 ? 2.62 : 2.45;
      r.line([KN[0] + Math.cos(a) * 2.75, KN[1] + Math.sin(a) * 2.75, KN[2]], [KN[0] + Math.cos(a) * q, KN[1] + Math.sin(a) * q, KN[2]], k % 6 ? 0.28 : 0.6, 0.010);
    }
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
      r.line([KN[0] + d[0] * 2.3, KN[1] + d[1] * 2.3, KN[2]], [KN[0] + d[0] * 3.05, KN[1] + d[1] * 3.05, KN[2]], 0.5, 0.010);
    });
    for (k = 0; k < 260; k++) r.dot([(R() - 0.5) * 70, 1.5 + R() * 22, -38 - R() * 6], 0.15 + R() * 0.7, 0.05 + R() * 0.05, R() * 6.28);
    dust(r, 90, LEN, 0.5);
    rooms.push(r);
  })();

  /* 1 findings: a tower per entry, on alternate sides of the street so each can be
     walked up to. Height is severity, floors are lit, the label is its id. */
  function TX(n) { return n % 2 ? (n > 4 ? 1.6 : 2.0) : n > 3 ? 3.7 : 4.6; }
  function TZ(n) { return -10.2 - n * 4.6; }
  (function () {
    var r = new Room(), F = DATA.findings || [];
    for (k = -14; k <= 14; k++) r.line([k * 1.3, -2, 0], [k * 1.3, -2, -LEN - 6], 0.15, 0.010);
    for (k = 0; k < 36; k++) r.line([-18, -2, -k * 1.3], [18, -2, -k * 1.3], 0.15, 0.010);
    F.forEach(function (f, n) {
      var x = TX(n), z = TZ(n), s = 0.78, h = 0.75 + f.s * 0.92, y0 = -2, y1 = y0 + h;
      var c = [[x - s, z + s], [x + s, z + s], [x + s, z - s], [x - s, z - s]];
      for (var e = 0; e < 4; e++) {
        var p = c[e], q = c[(e + 1) % 4];
        r.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]);
        r.line([p[0], y0, p[1]], [p[0], y1, p[1]], 0.95, 0.016, 0, n);
        r.line([p[0], y1, p[1]], [q[0], y1, q[1]], 1.25, 0.018, 0, n);
        r.line([p[0], y0, p[1]], [q[0], y0, q[1]], 0.7, 0.014, 0, n);
        for (var fl = 1; fl < h / 0.23; fl++) {
          var yy = y0 + fl * 0.23, t0 = R() * 0.5, t1 = t0 + 0.2 + R() * 0.45;
          r.line([p[0], yy, p[1]], [q[0], yy, q[1]], 0.13, 0.008, 0, n);
          if (R() > 0.35) r.line([p[0] + (q[0] - p[0]) * t0, yy, p[1] + (q[1] - p[1]) * t0], [p[0] + (q[0] - p[0]) * Math.min(1, t1), yy, p[1] + (q[1] - p[1]) * Math.min(1, t1)], 0.75, 0.020, R() * 6, n);
        }
      }
      r.quad([c[0][0], y1, c[0][1]], [c[1][0], y1, c[1][1]], [c[2][0], y1, c[2][1]], [c[3][0], y1, c[3][1]]);
      // severity pips on the mast, then the id
      r.line([x, y1, z], [x, y1 + 0.55, z], 0.8, 0.012, 0, n);
      r.dot([x, y1 + 0.58, z], 2.0, 0.075, n * 1.3, n);
      r.text(f.id, x - 0.62, y1 + 0.78, z, 0.25, 1.05, n);
      for (var g = 0; g < 4; g++) r.path(ringPts(4, 0.10, x - 0.45 + g * 0.3, y0 - 0.0 + 0.02, z + s + 0.4).map(function (v) { return [v[0], y0 + 0.02, z + s + 0.4 + (v[1] - (y0 + 0.02))]; }), g < f.s ? 1.1 : 0.2, 0.012, 0, n);
    });
    dust(r, 120, LEN, 0.5); rooms.push(r);
  })();

  /* 2 capabilities: a hub per group, a star per skill, slowly turning.
     phase carries the skill's number, so the one being read can be lit. */
  var STAR = [];
  (function () {
    var r = new Room(), S = DATA.skills || [];
    S.forEach(function (gp, g) {
      var hx = g % 2 ? 1.8 : 4.4, hy = [0.35, 0.1, 0.4, 0.05, 0.35, 0.1][g % 6], hz = -9.8 - g * 4.7;
      var pv = [hx, hy, hz, (g % 2 ? -1 : 1) * 0.17], n = gp.items.length, pts = [], q = 1.42;
      for (var i = 0; i < n; i++) {
        var yy = 0.86 - 1.72 * (i + 0.5) / n, rr = Math.sqrt(1 - yy * yy), th = i * 2.39996;
        pts.push([hx + Math.cos(th) * rr * q, hy + yy * q, hz + Math.sin(th) * rr * q]);
      }
      STAR.push({ pv: pv, pts: pts });
      pts.forEach(function (p, i) {
        r.line([hx, hy, hz], p, 0.42, 0.011, i, 20 + g, pv);
        r.line(p, pts[(i + 1) % n], 0.30, 0.009, i, 20 + g, pv);
        if (n > 4) r.line(p, pts[(i + 3) % n], 0.10, 0.007, -1, 20 + g, pv);
        r.dot(p, 1.7, 0.075, i, 20 + g, pv);
      });
      r.dot([hx, hy, hz], 2.6, 0.13, -1, 20 + g);
      r.text(gp.g, hx - gp.g.length * 0.125, hy - 2.12, hz, 0.25, 0.95, 20 + g);
    });
    for (var X = -6; X <= 6; X++) for (var Y = -3; Y <= 3; Y++) for (var Z = 0; Z < 12; Z++)
      r.dot([X * 2.6, Y * 2.6, -2 - Z * 3.4], 0.30, 0.018, X + Y * 2 + Z);
    dust(r, 60, LEN, 0.4); rooms.push(r);
  })();

  /* 3 story: a gate per chapter, on the beam. Lit as you reach it. */
  var GATE0 = -9, GATED = 4.05, CHAPN = (DATA.story || []).length || 1;
  (function () {
    var r = new Room();
    (DATA.story || []).forEach(function (c, n) {
      var z = GATE0 - n * GATED;
      r.path(ringPts(56, 1.75, 0, 0, z), 0.95, 0.020, 0, n);
      r.path(ringPts(56, 1.92, 0, 0, z), 0.30, 0.009, 0, n);
      for (k = 0; k < 60; k++) {
        a = k / 60 * 6.28319; var o = k % 5 ? 2.0 : 2.12;
        r.line([Math.cos(a) * 1.92, Math.sin(a) * 1.92, z], [Math.cos(a) * o, Math.sin(a) * o, z], k % 5 ? 0.35 : 0.8, 0.010, 0, n);
      }
      var y = String(c.year).split(/\s*[\u2192]\s*/).pop();
      r.text(y, -y.length * 0.135, 2.32, z, 0.27, 1.05, n);
    });
    for (k = -9; k <= 9; k++) r.line([k * 1.1, -2.5, 0], [k * 1.1, -2.5, -LEN], k ? 0.10 : 0.28, 0.009);
    for (k = 0; k < 37; k++) {
      r.line([-9.9, -2.5, -k * 1.1], [9.9, -2.5, -k * 1.1], 0.10, 0.009);
      r.line([-0.09, -2.5, -k * 1.1 - 0.55], [0.09, -2.5, -k * 1.1 - 0.55], 0.5, 0.009);
    }
    dust(r, 130, LEN, 0.5); rooms.push(r);
  })();

  /* 4 recon: a radar table. phase carries the bearing, so the sweep lights what it crosses. */
  var RAD = [2.7, -1.75, -17, 5.3], ARM = 0.52, CONT = [];
  (function () {
    var r = new Room(), c = RAD, on = 20;
    for (var j = 1; j <= 5; j++) {
      var pts = ringPts(90, c[3] * j / 5, 0, 0, 0).map(function (p) { return [c[0] + p[0], c[1], c[2] + p[1]]; });
      r.path(pts, j === 5 ? 1.0 : 0.30, j === 5 ? 0.022 : 0.010);
    }
    for (k = 0; k < 12; k++) { a = k / 12 * 6.28319; r.line([c[0], c[1], c[2]], [c[0] + Math.cos(a) * c[3], c[1], c[2] + Math.sin(a) * c[3]], 0.13, 0.009); }
    for (k = 0; k < 72; k++) { a = k / 72 * 6.28319; var o = c[3] * (k % 6 ? 1.03 : 1.06); r.line([c[0] + Math.cos(a) * c[3], c[1], c[2] + Math.sin(a) * c[3]], [c[0] + Math.cos(a) * o, c[1], c[2] + Math.sin(a) * o], 0.55, 0.012); }
    // clutter: short returns, brightest just after the arm has passed
    for (k = 0; k < 900; k++) {
      a = R() * 6.28319; var q = Math.sqrt(R()) * c[3] * 0.97, lump = Math.sin(a * 3 + 1) * Math.sin(q * 1.3) + Math.sin(a * 7 + q);
      if (lump < 0.35) continue;
      var a2 = a + 0.012 + R() * 0.03;
      r.line([c[0] + Math.cos(a) * q, c[1], c[2] + Math.sin(a) * q], [c[0] + Math.cos(a2) * q, c[1], c[2] + Math.sin(a2) * q], 1.0, 0.022, a, on);
    }
    // twelve contacts stand up off the table, one per reading on the page
    for (var v = 0; v < 12; v++) {
      var b = 0.35 + v / 12 * 6.28319, q2 = [0.62, 0.86, 0.42, 0.74, 0.92, 0.55][v % 6], x = c[0] + Math.cos(b) * c[3] * q2, z = c[2] + Math.sin(b) * c[3] * q2, y = c[1] + [1.5, 0.9, 2.1, 1.2, 0.8, 1.7][v % 6], d = 0.15;
      CONT.push([x, y, z, b]);
      r.line([x, c[1], z], [x, y, z], 1.1, 0.014, b, 60 + v);
      r.path([[x - d, y, z], [x, y + d, z], [x + d, y, z], [x, y - d, z], [x - d, y, z]], 1.9, 0.018, b, 60 + v);
      r.path(ringPts(12, 0.24, 0, 0, 0).map(function (p) { return [x + p[0], c[1], z + p[1]]; }), 1.2, 0.012, b, 60 + v);
    }
    // the arm and the wedge it drags
    for (k = 0; k < 46; k++) r.line([0, 0, 0], [1, 0, 0], k ? 0.55 * Math.exp(-k * 0.075) : 3.2, k ? 0.05 : 0.03, k * 0.021, 30);
    r.dot([c[0], c[1], c[2]], 2.4, 0.12, 0);
    dust(r, 110, LEN, 0.45); rooms.push(r);
  })();

  /* 5 replay: both recorded runs, one strand per entry through four stages.
     The player on the page says how far each strand has got and which are
     struck out (FIELD.replay), so the room is always at the same moment.
       110 + run*10 + stage  stage names     130 + run*10 + n  strand
       150 + run*10 + n      the strike where a strand leaves the run */
  var PX = 1.9, PZ = [-9, -16, -23, -30], SPOT = [[-1.15, 0.72], [-0.45, -0.78], [0.35, 0.82], [0.62, -0.42], [1.25, 0.30], [-1.2, -0.12]];
  (function () {
    var r = new Room(), D = (DATA.demos || []).slice(0, 2);
    PZ.forEach(function (z, n) {
      var w = 1.9, h = 1.35, x = PX;
      [1, 1.07].forEach(function (s, i) { r.path([[x - w * s, -h * s, z], [x + w * s, -h * s, z], [x + w * s, h * s, z], [x - w * s, h * s, z], [x - w * s, -h * s, z]], i ? 0.25 : 1.0, i ? 0.009 : 0.018, 0, n); });
      for (k = 1; k < 10; k++) r.line([x - w + k * w / 5, -h, z], [x - w + k * w / 5, h, z], 0.07, 0.007, 0, n);
      for (k = 1; k < 7; k++) r.line([x - w, -h + k * h / 3.5, z], [x + w, -h + k * h / 3.5, z], 0.07, 0.007, 0, n);
      D.forEach(function (d, m) { r.text((d.stages || [])[n] || '', x - w, h + 0.28, z, 0.24, 1.0, 110 + m * 10 + n); });
    });
    D.forEach(function (d, m) {
      (d.items || []).slice(0, 6).forEach(function (it, n) {
        var s = SPOT[n], through = it.out > 2, end = through ? -34 : PZ[it.out], g = 130 + m * 10 + n, x = 150 + m * 10 + n, pts = [], z;
        for (z = -4.5; z >= end; z -= 0.25) {
          var e = Math.min(1, (-4.5 - z) / 4), o = through ? Math.max(0, Math.min(1, (-30.5 - z) / 3.5)) : 0; e = e * e * (3 - 2 * e); o = o * o * (3 - 2 * o);
          pts.push([(PX + s[0]) * e * (1 - o) + Math.sin(z * 0.9 + n * 2) * 0.05 * (1 - o), s[1] * e * (1 - o) + Math.cos(z * 0.7 + n) * 0.05 * (1 - o), z]);
        }
        var lit = it.k === 'on' || it.k === 'ask' ? 1.5 : it.k === 'fix' ? 1.0 : 0.75;
        for (k = 0; k < pts.length - 1; k++) r.line(pts[k], pts[k + 1], lit, 0.024, -pts[k][2] * 0.9 + n * 1.9, g);
        if (through) return;
        var L = pts[pts.length - 1], c = 0.27;
        for (k = 0; k < 14; k++) { var u = k / 14, v = (k + 1) / 14; r.line([L[0], L[1] - u * u * 1.6, L[2] - u * 0.9], [L[0], L[1] - v * v * 1.6, L[2] - v * 0.9], 0.7 * (1 - u), 0.018, 0, x); }
        r.line([L[0] - c, L[1] - c, L[2] + 0.02], [L[0] + c, L[1] + c, L[2] + 0.02], 2.2, 0.034, 0, x); r.line([L[0] - c, L[1] + c, L[2] + 0.02], [L[0] + c, L[1] - c, L[2] + 0.02], 2.2, 0.034, 0, x);
      });
    });
    // raw noise thins out stage by stage
    for (k = 0; k < 420; k++) {
      var zz = -R() * 33, keep = zz > PZ[0] ? 1 : zz > PZ[1] ? 0.5 : zz > PZ[2] ? 0.18 : 0.04;
      if (R() > keep) continue;
      r.dot([PX + (R() - 0.5) * 3.7, (R() - 0.5) * 2.6, zz], 0.6, 0.020, R() * 6.28, 41);
    }
    for (k = -9; k <= 9; k++) r.line([k * 1.4, -2.3, 0], [k * 1.4, -2.3, -LEN], 0.08, 0.009);
    dust(r, 70, LEN, 0.4); rooms.push(r);
  })();
  // where the run stands: z is the camera's depth, h how far each strand has got, x whether it is struck out
  var RUN = { run: 0, stage: 0, pick: -1, z: -3.4, on: 0, hit: 0, judged: 0 }, RH = new Float32Array([9, 9, 9, 9, 9, 9]), RX = new Float32Array(6), RKEY = null, RTW = null;
  FIELD.replay = function (o) {
    var from = [], to = [], J = 0;
    o.fate.forEach(function (f) { if (f.done) J++; });
    // a verdict lands: the gate and the strand take the hit
    if (o.run === RUN.run && J > RUN.judged && G_OK && MOTION) { gsap.killTweensOf(RUN, 'hit'); gsap.fromTo(RUN, { hit: 1 }, { hit: 0, duration: 0.9, ease: 'power2.out' }); }
    RUN.judged = J;
    RUN.run = o.run; RUN.stage = o.stage; RUN.pick = o.pick; if (o.stage || o.pick >= 0) RUN.on = 1;
    for (var n = 0; n < 6; n++) {
      var f = o.fate[n], d = 9;
      if (f) {
        // an entry waits at the gate that will judge it; a judged one goes on or stops there
        d = f.done ? (f.out > 2 ? 34 : -PZ[f.out]) : o.stage >= f.at ? -PZ[f.at] - 0.4 : o.stage === 1 ? -PZ[2] - 2.6 : 9;
        if (!f.done && f.at === 2 && o.stage === 0) d = 9;
      }
      from.push([RH[n], RX[n]]); to.push([d, f && f.done && f.out < 3 ? 1 : 0]);
    }
    var z = o.stage === 0 ? -3.4 : PZ[o.stage] + 6.7, z0 = RUN.z, k = { v: 0 };
    if (RTW) RTW.kill();
    function put(v) { for (var n = 0; n < 6; n++) { RH[n] = from[n][0] + (to[n][0] - from[n][0]) * v; RX[n] = from[n][1] + (to[n][1] - from[n][1]) * Math.min(1, v * 2.5); } RUN.z = z0 + (z - z0) * v; }
    if (!G_OK || REDUCE) { put(1); return; }
    RTW = gsap.to(k, { v: 1, duration: Math.abs(z - z0) > 1 ? 1.5 : 0.9, ease: 'power2.inOut', onUpdate: function () { put(k.v); } });
  };

  /* 6 contact: calm water, one clean line, one point of light */
  var DOTZ = -44, BUOY = [[-1.6, -21], [1.5, -25.5], [4.6, -22], [3.0, -31]];
  (function () {
    var r = new Room();
    for (k = 0; k < 240; k++) r.dot([(R() - 0.5) * 80, 0.8 + R() * 26, -46 - R() * 6], 0.12 + R() * 0.6, 0.05 + R() * 0.05, R() * 6.28);
    r.dot([0, 0, DOTZ], 6, 0.42, 0, 50);
    r.line([-9, 0, DOTZ], [9, 0, DOTZ], 0.8, 0.035, 0, 51);
    for (k = 0; k < 4; k++) {
      var bx = BUOY[k][0], bz = BUOY[k][1], by = -1.72, pvb = [bx, by, bz, 0];
      r.line([bx, by, bz], [bx, by + 1.15, bz], 0.9, 0.022, 0, 80 + k);
      r.path([[bx - 0.2, by + 1.15, bz], [bx, by + 1.42, bz], [bx + 0.2, by + 1.15, bz], [bx, by + 0.95, bz], [bx - 0.2, by + 1.15, bz]], 1.2, 0.024, 0, 80 + k);
      r.dot([bx, by + 1.18, bz], 2.2, 0.11, 0, 80 + k);
      for (var w = 0; w < 3; w++) r.path(ringPts(40, 1.9, 0, 0, 0).map(function (p) { return [bx + p[0], by, bz + p[1] * 0.8]; }), 1.0, 0.018, w / 3, 90 + k, pvb);
      // its light on the water, coming towards you
      for (w = 1; w < 9; w++) r.line([bx - 0.05 - w * 0.018, by - 0.02, bz + w * 0.42], [bx + 0.05 + w * 0.018, by - 0.02, bz + w * 0.42], 1.2 / (1 + w * 0.2), 0.022, 0, 80 + k);
    }
    for (k = 1; k < 26; k++) { var yy = -1.8 - 0; r.line([-0.10 - k * 0.016, yy, DOTZ + 2 + k * 1.35], [0.10 + k * 0.016, yy, DOTZ + 2 + k * 1.35], 1.2 / (1 + k * 0.12), 0.03, k, 52); }
    rooms.push(r);
  })();
  var NR = rooms.length;

  /* the door between rooms: a tube face with its bezel */
  var door = new Room();
  function rr(w, h, c) {
    var o = [], q = [[w - c, h - c, 0], [-w + c, h - c, 1.5708], [-w + c, -h + c, 3.14159], [w - c, -h + c, 4.71239]];
    q.forEach(function (p) { for (var n = 0; n <= 6; n++) { var t = p[2] + n / 6 * 1.5708; o.push([p[0] + Math.cos(t) * c, p[1] + Math.sin(t) * c, 0]); } });
    o.push(o[0]); return o;
  }
  door.path(rr(DOOR.w, DOOR.h, 0.42), 1.5, 0.030);
  door.path(rr(DOOR.w + 0.16, DOOR.h + 0.16, 0.5), 0.42, 0.012);
  door.path(rr(DOOR.w + 0.55, DOOR.h + 0.55, 0.5), 0.55, 0.016);
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(function (c) {
    door.line([c[0] * (DOOR.w + 0.06), c[1] * (DOOR.h + 0.06), 0], [c[0] * (DOOR.w + 0.45), c[1] * (DOOR.h + 0.45), 0], 0.35, 0.010);
  });

  /* ---------- the signal -----------------------------------
     One polyline from the knot to the last point of light. Each
     vertex carries how noisy the signal still is there.
     --------------------------------------------------------- */
  function ss(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }
  function via(pts, z) {                          // smooth path through control points, by z
    for (var n = 0; n < pts.length - 1; n++) if (z <= pts[n][2] && z >= pts[n + 1][2]) {
      var u = ss(0, 1, (pts[n][2] - z) / Math.max(1e-4, pts[n][2] - pts[n + 1][2]));
      return [pts[n][0] + (pts[n + 1][0] - pts[n][0]) * u, pts[n][1] + (pts[n + 1][1] - pts[n][1]) * u];
    }
    return [0, 0];
  }
  var HUBS = (function () {
    var o = [[0, 0, 0]];
    (DATA.skills || []).forEach(function (g, n) { o.push([3.3 + (n % 2 ? 1.3 : -0.7), [0.7, -0.75, 0.95, -0.55, 0.8, -0.7][n % 6], -9.5 - n * 4.4]); });
    o.push([0, 0, -LEN]); return o;
  })();
  var ROUTE = [
    function (z) { return via([[KN[0], KN[1], 0], [KN[0], KN[1], KN[2]], [0.5, -0.55, -20], [0, 0, -LEN]], z); },
    function (z) { var e = ss(0, 6, -z) * ss(0, 6, LEN + z); return [Math.sin(z * 0.38) * 0.85 * e, (-0.55 + Math.cos(z * 0.51) * 0.3) * e]; },
    function (z) { return via(HUBS, z); },
    function (z) {
      var y = 0; for (var n = 0; n < CHAPN; n++) { var u = z - (GATE0 - n * GATED);
        if (u > -1.2 && u < 1.2) y += 0.95 * Math.exp(-Math.pow(u / 0.075, 2)) - 0.38 * Math.exp(-Math.pow((u + 0.2) / 0.085, 2)) + 0.12 * Math.exp(-Math.pow((u - 0.42) / 0.14, 2)); }
      return [0, y]; },
    function (z) { return via([[0, 0, 0], [RAD[0], RAD[1] + 0.04, RAD[2]], [0.6, 0.5, -29], [0, 0, -LEN]], z); },
    function () { return [0, 0]; },
    function () { return [0, 0]; }
  ];
  var NOISE = [[0.15, 0.125], [0.11, 0.08], [0.065, 0.045], [0.022, 0.018], [0.018, 0.012], [0.012, 0.003], [0, 0]];
  var UNW = 150;                                   // vertices that start life wound into the knot
  var path = [], from = [];                        // xyz, noise, light ; first vertex of each room
  (function () {
    for (var n = 0; n < NR; n++) {
      from.push(path.length);
      var z = n ? 0 : KN[2], end = n === NR - 1 ? DOTZ : -LEN;
      while (z > end) {
        var q = ROUTE[n](z), u = -z / LEN, li = 1;
        if (n === 5) li = 1 - 0.72 * ss(4, 7, -z) * (1 - ss(31, 34, -z));      // it has split into candidates
        path.push([q[0], q[1], z - n * LEN, NOISE[n][0] + (NOISE[n][1] - NOISE[n][0]) * u, li]);
        var fine = n === 3 && (function () { for (var c = 0; c < CHAPN; c++) if (Math.abs(z - (GATE0 - c * GATED)) < 0.5) return true; return false; })();
        z -= n === 0 && path.length < UNW ? 0.045 : fine ? 0.018 : 0.085;
      }
    }
    path.push([0, 0, DOTZ - (NR - 1) * LEN, 0, 1]); from.push(path.length);
  })();
  var NV = path.length, BEAM = new Float32Array(NV * 5);
  path.forEach(function (p, n) { BEAM.set(p, n * 5); });
  // where each wound vertex sits on the knot, in knot space
  function knotAt(u, t, jit) {
    var fa = 3 + jit * Math.sin(t * 5.1) * 0.9, fb = 2 + jit * Math.cos(t * 4.3) * 0.7, fc = 5 + jit * Math.sin(t * 3.7 + 1) * 1.1;
    var dl = 0.77 + 0.32 * Math.sin(t * 0.08), w = u * 6.28319;
    var x = Math.sin(fa * w + dl), y = Math.sin(fb * w), z = Math.sin(fc * w + 0.6 + dl * 0.5);
    var yaw = 1.54 + 0.55 * Math.sin(t * 0.17), pit = 1.48 + 0.30 * Math.sin(t * 0.11);
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pit), sx = Math.sin(pit);
    var x1 = x * cy + z * sy, z1 = -x * sy + z * cy, y1 = y * cx - z1 * sx; z1 = y * sx + z1 * cx;
    return [x1, y1, z1];
  }

  /* ---------- shaders ---------------------------------------- */
  var COMMON = `#version 300 es
precision highp float;
uniform mat4 uVP; uniform float uOff, uT, uMode, uFog0, uRough; uniform vec2 uRes; uniform float uPx;
uniform float uHi, uHiA, uPk, uReach, uGain; uniform float uRH[6], uRX[6]; uniform vec4 uRun;
float h2(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.31); }
float vn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
/* the ground: rough country in the hero, the same ground gone flat at the end */
float ground(vec2 q){
  float side = smoothstep(1.3, 11.0, abs(q.x));
  float n = vn(q * 0.17 + 3.0), m = vn(q * 0.55), s = vn(q * 1.7);
  float rough = side * (n * n * 7.2 + m * 1.5 * n + s * 0.22) + 0.10 * m;
  float calm = 0.035 * sin(q.x * 0.6 + uT * 0.5) * sin(q.y * 0.9 - uT * 0.7);
  return -1.8 + mix(calm, rough, uRough);
}
vec3 place(vec3 p, vec4 pv, float grp, float ph){
  if(uMode > 0.5 && uMode < 1.5) p.y = ground(p.xz);
  if(pv.w != 0.0){ float a = uT * pv.w, c = cos(a), s = sin(a); p -= pv.xyz; p.xz = mat2(c, -s, s, c) * p.xz; p += pv.xyz; }
  if(grp > 29.5 && grp < 30.5){ float a = uT * ${ARM.toFixed(3)} - ph; p = vec3(${RAD[0].toFixed(3)} + cos(a) * p.x * ${RAD[3].toFixed(3)}, ${RAD[1].toFixed(3)}, ${RAD[2].toFixed(3)} + sin(a) * p.x * ${RAD[3].toFixed(3)}); }
  if(grp > 40.5 && grp < 41.5) p += 0.10 * vec3(sin(uT * 2.1 + ph * 9.0), cos(uT * 1.7 + ph * 5.0), 0.0);
  if(grp > 89.5 && grp < 99.5) p = pv.xyz + (p - pv.xyz) * fract(uT * 0.32 + ph);      // ripples run outward
  p.z += uOff; return p;
}
float light(float i, float grp, float ph, vec3 p){
  if(grp > -0.5 && grp < 19.5){
    if(uMode > 10.5 && uMode < 11.5){                      // the street: the entry being read is lit, the ones behind you go dark
      float on = step(abs(grp - uHi), 0.5), up = (p.y - mod(uT * 1.5, 9.0) + 2.4) * 3.0;
      i *= mix(1.0, on > 0.5 ? 1.25 + 1.6 * uRun.w + 1.5 * exp(-up * up) : grp < uHi ? 0.10 : 0.34, uHiA);
    }
    if(uMode > 4.5 && uMode < 5.5) i *= abs(grp - uRun.y) < 0.5 ? 1.3 + 2.2 * uRun.w : 0.5;
    if(uMode > 2.5 && uMode < 3.5) i *= grp > uReach + 0.5 ? 0.30 : grp < uReach - 0.5 ? 0.07 : (uRes.x < uRes.y ? 1.1 : 2.0) + 1.6 * uRun.w;
    if(ph > 0.0) i *= 0.75 + 0.35 * sin(uT * 1.3 + ph * 4.0);
  } else if(uMode > 11.5 && uMode < 12.5 && grp > 19.5 && grp < 29.5){
    float on = step(abs(grp - 20.0 - uHi), 0.5), me = on * step(abs(ph - uPk), 0.4);
    i *= mix(0.9, on > 0.5 ? 0.85 + 2.4 * me + 0.9 * uRun.w : grp - 20.0 < uHi ? 0.10 : 0.30, uHiA);
  } else if(grp > 59.5 && grp < 71.5){                     // a contact flares as the arm crosses it, and stays lit while it is the one on the page
    float d = mod(uT * ${ARM.toFixed(3)} - ph, 6.28319);
    i *= 0.34 + 1.6 * exp(-d * 1.3) + 1.1 * step(abs(grp - 60.0 - uPk), 0.4);
  } else if(grp > 79.5 && grp < 99.5){
    bool ring = grp > 89.5; float on = step(abs(grp - (ring ? 90.0 : 80.0) - uPk), 0.4);
    if(ring){ float w = fract(uT * 0.32 + ph); i *= on * (1.0 - w) * smoothstep(0.0, 0.15, w) * 1.3; }
    else i *= mix(0.42, 2.0, on) * (0.92 + 0.08 * sin(uT * 2.0 + grp * 1.7));
  } else if(grp < 20.5 && grp > 19.5){ float d = mod(uT * ${ARM.toFixed(3)} - ph, 6.28319); i *= 0.05 + 1.3 * exp(-d * 1.1); }
  else if(grp > 109.5){                                    // the replay room
    float g = floor(grp + 0.5) - 110.0, kind = floor(g / 20.0), run = floor(mod(g, 20.0) / 10.0); int n = int(mod(g, 10.0));
    if(abs(run - uRun.x) > 0.5) return 0.0;
    if(kind < 0.5) i *= abs(float(n) - uRun.y) < 0.5 ? 1.7 : 0.45;
    else if(kind < 1.5){
      if(uRes.x < uRes.y) i *= 0.38;                         // on phones the strands run behind the text
      float d = uRH[n] + (p.z - uOff), me = abs(float(n) - uRun.z) < 0.5 ? 1.0 : 0.0, any = step(-0.5, uRun.z);
      i *= smoothstep(-4.6, -9.0, p.z - uOff);
      if(d < 0.0) return i * 0.05 * uGain;
      i *= mix(1.0, mix(0.34, 1.9, me), any) * (1.0 - 0.55 * uRX[n]);
      i *= 0.55 + 1.6 * pow(fract(ph * 0.08 - uT * 0.42), 9.0) + (4.5 + 5.0 * me * uRun.w) * exp(-d * d * 5.0) * (1.0 - uRX[n]);
    } else i *= uRX[n] * (abs(float(n) - uRun.z) < 0.5 ? 1.8 + 2.0 * uRun.w : 0.8);
  }
  else if(grp > 49.5 && grp < 50.5) i *= 0.9 + 0.1 * sin(uT * 1.4);
  else if(grp > 51.5 && grp < 52.5) i *= 0.5 + 0.5 * sin(uT * 2.2 + ph * 2.1);
  else if(ph > 0.0 && grp < 0.0) i *= 0.8 + 0.3 * sin(uT * 0.8 + ph * 3.0);
  if(uMode > 0.5 && uMode < 1.5){
    float c = smoothstep(-1.7, 1.6, p.y), sw = p.z - uOff + mod(uT * 5.0, 58.0) - 6.0;
    i *= 0.45 + c * 1.35 + 1.3 * exp(-sw * sw * 0.7) * (0.3 + 0.7 * uRough);
  }
  if(uMode > 0.5 && uMode < 1.5) i *= mix(smoothstep(-46.0, -20.0, p.z - uOff) * 0.8 + 0.2, 1.0, uRough);
  return i * uGain;
}
float fog(float w){ return exp(-max(w - uFog0, 0.0) * 0.040) * smoothstep(0.10, 0.9, w); }
`;
  var V_LINE = COMMON + `
layout(location=0) in vec2 q; layout(location=1) in vec3 a; layout(location=2) in vec3 b; layout(location=3) in vec4 m; layout(location=4) in vec4 pv;
out float vI; out vec2 vE;
void main(){
  vec3 A = place(a, pv, m.w, m.z), B = place(b, pv, m.w, m.z);
  vec4 ca = uVP * vec4(A, 1.0), cb = uVP * vec4(B, 1.0);
  const float n = 0.06;
  if(ca.w < n && cb.w < n){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vI = 0.0; vE = vec2(0.0); return; }
  if(ca.w < n) ca = mix(ca, cb, (n - ca.w) / (cb.w - ca.w)); else if(cb.w < n) cb = mix(cb, ca, (n - cb.w) / (ca.w - cb.w));
  vec4 c = q.x < 0.5 ? ca : cb;
  vec2 d = (cb.xy / cb.w - ca.xy / ca.w) * uRes; float L = length(d); d = L > 1e-4 ? d / L : vec2(1.0, 0.0);
  float hw = 0.5 * m.y * uPx / c.w, mn = 0.55, e = min(max(hw, mn), 5.0);
  float ext = e + 1.0;
  c.xy += (vec2(-d.y, d.x) * q.y * ext + d * (q.x * 2.0 - 1.0) * min(e, 1.0)) * 2.0 / uRes * c.w;
  c.z -= 0.0006 * c.w;
  gl_Position = c; vE = vec2(q.y * ext, e);
  vec3 P = q.x < 0.5 ? A : B;
  vI = light(m.x, m.w, m.z, P) * fog(c.w) * sqrt(min(1.0, hw / mn)) / sqrt(max(1.0, e / 3.5)) * smoothstep(0.1, 2.6, c.w);
}`;
  var F_LINE = `#version 300 es
precision highp float; in float vI; in vec2 vE; out vec4 o;
void main(){ o = vec4(vec3(vI * (1.0 - smoothstep(vE.y - 0.6, vE.y + 0.9, abs(vE.x)))), 1.0); }`;

  var V_BEAM = COMMON + `
layout(location=0) in vec2 q; layout(location=1) in vec3 a; layout(location=2) in vec2 na; layout(location=3) in vec3 b; layout(location=4) in vec2 nb;
uniform float uW, uId0;
out float vI; out vec2 vE;
vec3 wob(vec3 p, float n){
  float s = p.z; float j = floor(uT * 24.0);
  float hf = vn(vec2(s * 9.0, j * 0.37)) - 0.5, hg = vn(vec2(s * 9.0 + 40.0, j * 0.53)) - 0.5;
  float lf = vn(vec2(s * 1.7 + uT * 2.4, 4.0)) - 0.5, lg = vn(vec2(s * 1.7 - uT * 2.0, 9.0)) - 0.5;
  float sp = step(0.93, vn(vec2(s * 4.0, j * 0.71))) * (h2(vec2(floor(s * 30.0), j)) - 0.5) * 3.0;
  return p + vec3(hg * 0.8 + lg * 1.1, hf + lf * 1.2 + sp * 0.6, 0.0) * n;
}
void main(){
  vec3 A = wob(a, na.x), B = wob(b, nb.x);
  vec4 ca = uVP * vec4(A, 1.0), cb = uVP * vec4(B, 1.0);
  const float n = 0.06;
  if(ca.w < n && cb.w < n){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vI = 0.0; vE = vec2(0.0); return; }
  if(ca.w < n) ca = mix(ca, cb, (n - ca.w) / (cb.w - ca.w)); else if(cb.w < n) cb = mix(cb, ca, (n - cb.w) / (ca.w - cb.w));
  vec4 c = q.x < 0.5 ? ca : cb;
  vec2 d = (cb.xy / cb.w - ca.xy / ca.w) * uRes; float L = length(d); d = L > 1e-4 ? d / L : vec2(1.0, 0.0);
  float hw = 0.5 * uW * uPx / c.w, e = min(max(hw, 0.9), 13.0), ext = e + 1.2;
  c.xy += (vec2(-d.y, d.x) * q.y * ext + d * (q.x * 2.0 - 1.0) * min(e, 1.2)) * 2.0 / uRes * c.w;
  gl_Position = c; vE = vec2(q.y * ext, e);
  float s = -(q.x < 0.5 ? a.z : b.z), li = q.x < 0.5 ? na.y : nb.y;
  float pk = pow(fract(s * 0.055 - uT * 0.55), 14.0) + pow(fract(s * 0.021 - uT * 0.33 + 0.4), 22.0);
  vI = li * (0.80 + 2.4 * pk) * exp(-max(c.w - uFog0, 0.0) * 0.016) * smoothstep(0.4, 4.5, c.w) * uGain;
}`;
  var F_BEAM = `#version 300 es
precision highp float; in float vI; in vec2 vE; out vec4 o;
void main(){ float x = abs(vE.x) / vE.y; o = vec4(vec3(vI * (exp(-x * x * 2.2) + 0.5 * exp(-x * x * 14.0)) * (1.0 - smoothstep(vE.y, vE.y + 1.1, abs(vE.x)))), 1.0); }`;

  var V_DOT = COMMON + `
layout(location=0) in vec3 a; layout(location=1) in vec4 m; layout(location=2) in vec4 pv; out float vI;
void main(){
  vec3 A = place(a, pv, m.w, m.z); vec4 c = uVP * vec4(A, 1.0);
  if(c.w < 0.1){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vI = 0.0; return; }
  float s = m.y * uPx / c.w, r = max(s, 1.1); gl_PointSize = min(r * 2.6 + 1.5, 90.0);
  c.z -= 0.0006 * c.w; gl_Position = c;
  vI = light(m.x, m.w, m.z, A) * (m.w > 49.5 || m.y > 0.049 && m.w < -0.5 ? 1.0 : fog(c.w)) * min(1.0, s / r) * smoothstep(0.3, 1.4, c.w);
}`;
  var F_DOT = `#version 300 es
precision highp float; in float vI; out vec4 o;
void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); o = vec4(vec3(vI * (exp(-r * 5.0) - 0.0067) * step(r, 1.0)), 1.0); }`;

  var V_FACE = COMMON + `
layout(location=0) in vec3 a;
void main(){ gl_Position = uVP * vec4(place(a, vec4(0.0), -1.0, 0.0), 1.0); }`;
  var F_FACE = `#version 300 es
precision highp float; uniform float uShade; out vec4 o; void main(){ o = vec4(vec3(uShade), 1.0); }`;

  // the face of a door: a rounded screen
  var V_DOOR = `#version 300 es
precision highp float; layout(location=0) in vec2 q; uniform mat4 uVP; uniform vec3 uC; uniform vec2 uH; out vec2 v;
void main(){ v = q * uH; gl_Position = uVP * vec4(uC + vec3(v, 0.0), 1.0); }`;
  var F_DOOR = `#version 300 es
precision highp float; in vec2 v; uniform vec2 uH; uniform float uGlass, uT; out vec4 o;
void main(){ vec2 d = abs(v) - uH + 0.42; if(length(max(d, 0.0)) > 0.42) discard;
  float s = 0.5 + 0.5 * cos(v.y * 90.0), rq = (v.y / uH.y - 1.4 + fract(uT * 0.16) * 2.8) * 5.0, roll = exp(-rq * rq);
  o = vec4(vec3(uGlass * (0.35 + 0.65 * s) * (1.0 + roll * 2.0)), 1.0); }`;

  var V_FULL = `#version 300 es
layout(location=0) in vec2 p; out vec2 v; void main(){ v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

  /* ---------- the tube: persistence, light spill, colour ------ */
  /* Persistence, plus the burn: a heading drawn straight into the
     phosphor so it decays like any other light on the glass. */
  var PERSIST = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D uScene, uPrev, uBurn; uniform float uDecay; uniform float uBurnAmt; uniform float uFloor;
void main(){
float s = texture(uScene, v).r;
s = max(s, texture(uBurn, v).r * uBurnAmt);
// the small floor lets every trail reach true black; nothing stains the glass
float p = max(texture(uPrev, v).r * uDecay - uFloor, 0.0);
s = max(s, p);
o = vec4(vec3(s >= 0.0 && s < 1000.0 ? s : 0.0), 1.0);          // a bad value must never get into the trail
}`;

  /* Light spill: the glow is a real blur of the picture, at a quarter
     and a sixteenth of its size, so halos are round and soft and cost
     very little. */
  var BLUR = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D uTex; uniform vec2 uDir; uniform float uKnee;
float s(vec2 d){ float x = texture(uTex, v + d).r; return uKnee > 0.0 ? x * smoothstep(0.0, uKnee, x) : x; }
void main(){
float c = s(vec2(0.0)) * 0.227;
c += (s(uDir * 1.385) + s(-uDir * 1.385)) * 0.316;
c += (s(uDir * 3.231) + s(-uDir * 3.231)) * 0.0703;
o = vec4(vec3(c), 1.0);
}`;

  var PRESENT = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D uTex, uB1, uB2; uniform vec2 uRes; uniform float uT; uniform float uVel;
uniform vec3 uTint; uniform float uDeg; uniform float uAcq; uniform float uHiss; uniform float uCss;
uniform vec4 uQ[12]; uniform float uQN;
vec2 curve(vec2 uv, float k){
uv = uv * 2.0 - 1.0;
vec2 off = abs(uv.yx) / vec2(7.0, 5.5);
uv += uv * off * off * k;
return uv * 0.5 + 0.5;
}
float inb(vec2 uv){ return step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0); }
float samp(vec2 uv){ return texture(uTex, uv).r * inb(uv); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5453); }
/* phosphor under rising beam current: deep and saturated when faint, the
 theme's colour in the middle, almost white where it is overdriven */
vec3 ramp(float x){
vec3 deep = pow(uTint, vec3(1.75)) * vec3(1.0, 0.92, 0.92);
vec3 c = mix(deep, uTint, smoothstep(0.04, 0.55, x)) * min(x, 1.25);
return c + (mix(uTint, vec3(1.0), 0.62) - c * 0.55) * smoothstep(0.85, 2.1, x) * 0.85;
}
void main(){
vec2 vv = v;
if(uAcq > 0.001){
  float a2 = uAcq * uAcq;
  vv.y = fract(vv.y + a2 * 0.55 * sin(uT * 7.0) + a2 * uT * 0.9);
  vv.x += (hash(vec2(floor(vv.y * 140.0), floor(uT * 24.0))) - 0.5) * 0.05 * a2;
}
if(uDeg > 0.001){
  vv += vec2(sin(vv.y * 13.0 + uT * 31.0), cos(vv.x * 9.0 + uT * 23.0)) * 0.011 * uDeg;
  vec2 cc = vv - 0.5; float a = uDeg * 0.05 * sin(uT * 19.0);
  vv = 0.5 + mat2(cos(a), -sin(a), sin(a), cos(a)) * cc * (1.0 + 0.05 * uDeg);
}
vec2 uv = curve(vv, 1.0);
float b1 = texture(uB1, uv).r * inb(uv), b2 = texture(uB2, uv).r * inb(uv);
float glow = b1 * 0.42 + b2 * 0.62;

/* the picture gives way to what you are reading: behind each block of
   text the beam current drops, with a soft edge */
vec2 css = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uCss;
float q = 1.0;
for(int i = 0; i < 12; i++){
  if(float(i) >= uQN) break;
  vec4 b = uQ[i];
  vec2 e = max(abs(css - b.xy) - b.zw, 0.0);
  q = min(q, smoothstep(-10.0, 130.0, length(e)));
}
float kl = mix(0.15, 1.0, q), kg = mix(0.42, 1.0, q);

float x = samp(uv) * kl + glow * kg;
x *= 1.0 + uVel * 0.55;
vec3 col = ramp(x);
if(uDeg > 0.001){
  float sp = 0.014 * uDeg;
  vec3 c = vec3(samp(curve(vv + vec2(sp, 0.0), 1.02 + uDeg * 0.06)), samp(uv), samp(curve(vv - vec2(sp, 0.0), 0.98 - uDeg * 0.06))) + glow;
  vec3 rb = 0.5 + 0.5 * cos(6.2832 * (vv.y * 1.7 + vv.x * 0.8 + uT * 2.6 + vec3(0.0, 0.33, 0.67)));
  col = mix(col, c * rb * 1.35 + col * 0.35, clamp(uDeg, 0.0, 1.0)) * (1.0 + uDeg * 0.5);
}
// aperture grille, fine and in CSS pixels so every screen density matches;
// bright light spills over it. Scanlines are the glass layer's job.
float g = 0.5 + 0.5 * cos(gl_FragCoord.x / uCss * 2.0944);
col *= 1.0 - 0.16 * (1.0 - g) * (1.0 - smoothstep(0.5, 1.4, x));
// grain doubles as dither, so dark gradients never band
col += (hash(gl_FragCoord.xy + fract(uT) * 91.7) - 0.5) * (0.014 + uVel * 0.04);
col += (hash(gl_FragCoord.xy * 0.5 + uT * 60.0) - 0.4) * (0.42 * uAcq + 0.55 * uHiss) * uTint;
float vg = pow(max(16.0 * uv.x * uv.y * (1.0 - uv.x) * (1.0 - uv.y), 0.0), 0.22);
col *= clamp(vg, 0.0, 1.0);
o = vec4(max(col, 0.0), 1.0);
}`;


  function sh(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('[world]', gl.getShaderInfoLog(s));
    return s;
  }
  function prog(vs, fs) {
    var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error('[world]', gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var nm = gl.getActiveUniform(p, i).name; u[nm.replace('[0]', '')] = gl.getUniformLocation(p, nm); }
    return { p: p, u: u };
  }
  var P = {}, B = {}, ready = false;
  function vbo(data, use) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use || gl.STATIC_DRAW); return b; }
  function attr(loc, n, stride, off, div) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride, off); gl.vertexAttribDivisor(loc, div || 0); }
  var HALF = false, FLOOR = 0.0006;

  function lineVao(arr) {
    var v = gl.createVertexArray(); gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, B.q); attr(0, 2, 8, 0);
    vbo(new Float32Array(arr)); attr(1, 3, 56, 0, 1); attr(2, 3, 56, 12, 1); attr(3, 4, 56, 24, 1); attr(4, 4, 56, 40, 1);
    return { v: v, n: arr.length / 14 };
  }
  function init() {
    HALF = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    FLOOR = HALF ? 0.0006 : 0.0045;
    P.line = prog(V_LINE, F_LINE); P.beam = prog(V_BEAM, F_BEAM); P.dot = prog(V_DOT, F_DOT); P.face = prog(V_FACE, F_FACE); P.door = prog(V_DOOR, F_DOOR);
    P.pers = prog(V_FULL, PERSIST); P.blur = prog(V_FULL, BLUR); P.pres = prog(V_FULL, PRESENT);
    B.q = vbo(new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]));
    B.full = gl.createVertexArray(); gl.bindVertexArray(B.full); vbo(new Float32Array([-1, -1, 3, -1, -1, 3])); attr(0, 2, 0, 0);
    B.sq = gl.createVertexArray(); gl.bindVertexArray(B.sq); vbo(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); attr(0, 2, 0, 0);
    B.room = rooms.concat([door]).map(function (r) {
      var o = { l: lineVao(r.l), pn: r.p.length / 11, fn: r.f.length / 3 };
      if (o.pn) { o.p = gl.createVertexArray(); gl.bindVertexArray(o.p); vbo(new Float32Array(r.p)); attr(0, 3, 44, 0); attr(1, 4, 44, 12); attr(2, 4, 44, 28); }
      if (o.fn) { o.f = gl.createVertexArray(); gl.bindVertexArray(o.f); vbo(new Float32Array(r.f)); attr(0, 3, 0, 0); }
      return o;
    });
    // terrain, shared by the first and last rooms
    var g = [], idx = [], NX = COARSE ? 74 : 124, NZ = COARSE ? 62 : 96, z, x;
    var X = function (i) { var u = i / NX * 2 - 1; return (u * 0.45 + u * u * u * 0.55) * 36; }, Z = function (j) { return 5 - j / NZ * 52; };
    var ln = [], vx = [];
    for (z = 0; z <= NZ; z++) for (x = 0; x <= NX; x++) {
      vx.push(X(x), 0, Z(z));
      if (x < NX) ln.push(X(x), 0, Z(z), X(x + 1), 0, Z(z), 0.62, 0.014, 0, -1, 0, 0, 0, 0);
      if (x < NX && z < NZ) { var o = z * (NX + 1) + x; idx.push(o, o + 1, o + NX + 1, o + 1, o + NX + 2, o + NX + 1); }
    }
    B.tl = lineVao(ln);
    B.tf = gl.createVertexArray(); gl.bindVertexArray(B.tf); vbo(new Float32Array(vx)); attr(0, 3, 0, 0);
    var ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW); B.tn = idx.length;
    // the signal: each instance reads vertex n and n+1 of one buffer
    B.beamBuf = vbo(BEAM, gl.DYNAMIC_DRAW); B.beam = gl.createVertexArray();
    B.burn = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, B.burn);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    texp(gl.LINEAR);
    gl.bindVertexArray(null); ready = true;
  }
  function texp(f) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /* ---------- buffers ---------------------------------------- */
  var W = 0, H = 0, lastW = 0, lastH = 0, scale = COARSE ? 0.8 : 1, MIN = 0.5, MAXDPR = 1.5;
  var scene = null, acc = [null, null], glow = [null, null, null, null], cur = 0, stale = true;
  function target(w, h, deep) {
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    if (HALF) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    texp(gl.LINEAR);
    var f = gl.createFramebuffer(), d = null; gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    if (deep) { d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, d); }
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    return { t: t, f: f, d: d, w: w, h: h };
  }
  function drop(x) { if (!x) return; gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); if (x.d) gl.deleteRenderbuffer(x.d); }
  function build() {
    var dpr = Math.min(window.devicePixelRatio || 1, MAXDPR) * scale;
    W = Math.max(2, Math.floor(innerWidth * dpr)); H = Math.max(2, Math.floor(innerHeight * dpr));
    cv.width = W; cv.height = H;
    [scene, acc[0], acc[1]].concat(glow).forEach(drop);
    scene = target(W, H, true); acc = [target(W, H), target(W, H)]; cur = 0;
    var a4 = Math.max(2, W >> 2), b4 = Math.max(2, H >> 2), a16 = Math.max(2, W >> 4), b16 = Math.max(2, H >> 4);
    glow = [target(a4, b4), target(a4, b4), target(a16, b16), target(a16, b16)];
    lastW = innerWidth; lastH = innerHeight;
  }
  var rz = 0;
  function onResize() {
    clearTimeout(rz); rz = setTimeout(function () {
      if (innerWidth !== lastW || Math.abs(innerHeight - lastH) > 140) { stale = true; KEYS = null; }
    }, 160);
  }
  addEventListener('resize', onResize, { passive: true }); addEventListener('orientationchange', onResize, { passive: true });

  /* ---------- colour ----------------------------------------- */
  var TINT = new Float32Array([1.0, 0.615, 0.10]);
  window.__setFieldTint = function (r, g, b) { TINT[0] = r; TINT[1] = g; TINT[2] = b; };

  /* ---------- the flight --------------------------------------
     Scroll position picks the camera pose. Poses are tied to the
     page's own elements, so the flight re-fits itself whenever
     the layout or the content changes.
       z room depth, x/y offset, yaw/pitch, roll
       sx/sy where the vanishing point sits on the glass, so the
       room stays clear of the text
     ----------------------------------------------------------- */
  var SECS = ['hero', 'findings-sec', 'skills-sec', 'trace-sec', 'recon-sec', 'replay-sec', 'contact-sec'];
  var KEYS = null;
  var IN = [                                            // pose on arrival, and at the end of the read
    [{ z: 0, y: 0.95, sx: 0.44 }, { z: 0, y: 0.95, sx: 0.44 }],
    [{ z: -2.6, x: 1.9, y: 0.70, sx: 0.44, pitch: 0.02 }, { z: -29.5, x: 1.0, y: 0.9, sx: 0.50 }],
    [{ z: -3.2, x: 1.9, y: 0.2, sx: 0.50 }, { z: -30, x: 1.0, y: 0.3, sx: 0.50 }],
    [{ z: -1.4, x: 0.15, y: 0.35, sx: 0.50 }, { z: -29.4, x: 0.15, y: 0.35, sx: 0.60 }],
    [{ z: -2.0, x: 2.0, y: 2.6, pitch: -0.20, sx: 0.48 }, { z: -21, x: 0.8, y: 1.6, pitch: -0.06, sx: 0.56 }],
    [{ z: -3.4, x: 0.6, y: 0.5, sx: 0.48 }, { z: -24, x: 0.8, y: 0.6, sx: 0.62 }],
    [{ z: -6, y: 0.1, sx: 0.40 }, { z: -13, y: 0.25, sx: 0.44 }]
  ];
  /* Stops: the places in a room that belong to one thing on the page. The
     camera holds there for as long as that thing is being read. */
  var STOPS = [], NOW = { room: -1, i: -1 }, PICK = { k: -9, t: 0 }, HELD = null;
  function at(room, i) {
    if (room === 1) { var tall = Math.max(0, DATA.findings[i].s - 2); return { z: TZ(i) + 6.2 + tall * 0.9, x: TX(i), y: 0.25 + tall * 0.32, sx: 0.60 }; }
    if (room === 2) return { z: STAR[i].pv[2] + 5.0, x: STAR[i].pv[0], y: STAR[i].pv[1] - 0.72, sx: 0.61 };
    if (room === 3) return { z: GATE0 - i * GATED + 6.9, x: 0.15, y: 0.35, sx: 0.60, roll: i % 2 ? 0.03 : -0.03 };
    return { z: -2.4, x: 2.7, y: 3.1, pitch: -0.27, sx: 0.60 };
  }
  function stops(n, sec) {
    var vh = innerHeight || 1, y0 = window.pageYOffset || 0, o = [];
    function rect(e) { var r = e.getBoundingClientRect(); return [r.top + y0, r.bottom + y0]; }
    if (n === 4) { var q = rect(document.getElementById('recon')); return [{ i: 0, a: q[0] - vh * 0.75, b: q[1] - vh * 0.55, y: q[0] - 70 }]; }
    if (n === 2) {
      // held on screen while the page scrolls: the groups share out the distance
      var host = document.getElementById('skills'), hold = host.querySelector('.sk-hold');
      if (hold && getComputedStyle(hold).position === 'sticky') {
        var h = rect(host), run = h[1] - h[0] - hold.offsetHeight, N = hold.children.length, top = h[0] - parseFloat(getComputedStyle(hold).top);
        for (var k = 0; k < N; k++) o.push({ i: k, a: top + run * (k + (k ? 0.18 : -0.6)) / N, b: top + run * (k + 0.80) / N, y: top + run * (k + 0.5) / N });
        return o;
      }
    }
    [].forEach.call(sec.querySelectorAll(n === 3 ? '.st-ch' : '[data-stop]'), function (e, k) { var r = rect(e); o.push({ i: k, a: r[0] - vh * 0.62, b: r[1] - vh * (n === 3 ? 0.74 : 0.70), y: r[0] - 70 }); });
    return n < 5 ? o : [];
  }
  // the page can ask to be taken to a stop, or hold one light on
  FIELD.go = function (room, i) { if (!KEYS) measure(); STOPS.forEach(function (s) { if (s.room === room && s.i === i) window.scrollTo({ top: s.y, behavior: REDUCE ? 'auto' : 'smooth' }); }); };
  FIELD.hold = function (room, i, k) { HELD = room === null ? null : { room: room, i: i, k: k }; };
  FIELD.hit = function (v) { if (!G_OK || !MOTION) return; gsap.killTweensOf(RUN, 'hit'); gsap.fromTo(RUN, { hit: v }, { hit: 0, duration: 0.9, ease: 'power2.out' }); };

  /* which stop the camera is at, and which light within it is on */
  var TAG = document.getElementById('tag'), TAGT = TAG && TAG.querySelector('b'), TAGN = '';
  function follow(y, n) {
    var s = null, k = -9, i;
    for (i = 0; i < STOPS.length; i++) if (y >= STOPS[i].a && y <= STOPS[i].b) s = STOPS[i];
    var room = s ? s.room : n === NR - 1 ? NR - 1 : -1, idx = s ? s.i : room > 0 ? 0 : -1;
    if (room !== NOW.room || idx !== NOW.i) {
      if (s && s.room < 4) FIELD.hit(0.9);
      NOW = { room: room, i: idx }; PICK.t = t; FIELD.onstop && FIELD.onstop(room, idx);
    }
    if (s && s.room < 3) { HI.g = s.i; HI.on = 1; HI.room = s.room; } else if (n !== HI.room) HI.on = 0;
    if (room === 2) k = Math.floor((t - PICK.t) / 0.95) % STAR[idx].pts.length;
    else if (room === 4) { var arm = (t * ARM) % 6.28319; k = 11; for (i = 0; i < 12; i++) if (arm >= CONT[i][3]) k = i; }
    else if (room === NR - 1) k = Math.floor((t - PICK.t) / 1.7) % 4;
    if (HELD && HELD.room === room && (room !== 2 || HELD.i === idx)) k = HELD.k;
    if (k !== PICK.k) { PICK.k = k; if (room > 0) FIELD.onpick && FIELD.onpick(room, idx, k); }
    // a name follows the light, in the room itself
    var p = null, name = '';
    if (room === 2 && n === 2) {
      var C = STAR[idx], q = C.pts[k], an = t * C.pv[3], c = Math.cos(an), d = Math.sin(an), X = q[0] - C.pv[0], Z = q[2] - C.pv[2];
      p = [C.pv[0] + c * X + d * Z, q[1], C.pv[2] - d * X + c * Z - 2 * LEN]; name = DATA.skills[idx].items[k];
    } else if (room === 4 && n === 4) { p = [CONT[k][0], CONT[k][1] + 0.15, CONT[k][2] - 4 * LEN]; name = (FIELD.names && FIELD.names[4] || [])[k] || ''; }
    else if (room === NR - 1) { p = [BUOY[k][0], -0.32, BUOY[k][1] - (NR - 1) * LEN]; name = (FIELD.names && FIELD.names[6] || [])[k] || ''; }
    if (!TAG) return;
    var w = p ? VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15] : 0, vw = innerWidth, vh = innerHeight, on = p && w > 1 && vw >= 900;
    if (on) {
      var sx = ((VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12]) / w * 0.5 + 0.5) * vw, sy = (0.5 - (VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13]) / w * 0.5) * vh;
      if (name !== TAGN) { TAGN = name; TAGT.textContent = name; TAG.classList.remove('go'); void TAG.offsetWidth; TAG.classList.add('go'); TAG._w = TAGT.offsetWidth; }
      var flip = sx + 46 + TAG._w > vw - 34; TAG.classList.toggle('flip', flip);
      on = sx > vw * 0.5 && sx < vw - 20 && sy > 60 && sy < vh - 40;
      TAG.style.transform = 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px)';
    }
    TAG.classList.toggle('on', !!on);
  }

  function measure() {
    STOPS = [];
    var vh = innerHeight || 1, y0 = window.pageYOffset || 0, max = document.documentElement.scrollHeight - vh, K = [];
    var S = SECS.map(function (id) { var e = document.getElementById(id), r = e.getBoundingClientRect(); return { t: r.top + y0, h: r.height, e: e }; });
    var cons = document.getElementById('console-sec'); if (cons) S[5].h = cons.getBoundingClientRect().bottom + y0 - S[5].t;
    function key(y, n, o) { K.push({ y: y, z: o.z - n * LEN, x: o.x || 0, h: o.y || 0, yaw: o.yaw || 0, pitch: o.pitch || 0, roll: o.roll || 0, sx: o.sx || 0 }); }
    key(0, 0, IN[0][0]);
    key(vh * 0.30, 0, { z: -1.5, y: 0.95, sx: 0.34 });
    key(vh * 0.95, 0, { z: -11, x: 0.9, y: 0.35, sx: 0.12, roll: 0.10, yaw: 0.06 });
    for (var n = 1; n < NR; n++) {
      var T = S[n].t, E = T + S[n].h, dir = n % 2 ? 1 : -1;
      key(T - vh * 0.52, n - 1, { z: -LEN + 6.5, y: 0.28, sx: 0.05, roll: 0.05 * dir });
      key(T - vh * 0.30, n, { z: 0.6, y: 0.26 });               // nose on the glass, dead centre
      key(T - vh * 0.22, n, { z: -0.6, y: 0.26 });
      key(T + vh * 0.12, n, IN[n][0]);
      stops(n, S[n].e).forEach(function (s, k, L) {
        var p = at(n, s.i), a = Math.max(s.a, T + vh * 0.13 + k * 2), b = Math.max(s.b, a + 1);
        if (k < L.length - 1) b = Math.min(b, Math.max(a + 1, L[k + 1].a - vh * 0.22));      // always leave room to fly
        key(a, n, p); p.z -= 0.35; key(b, n, p);
        STOPS.push({ room: n, i: s.i, a: a - vh * 0.16, b: b + vh * 0.10, y: Math.max(a, Math.min(b, s.y)) });
      });
      if (n === 5) {
        var rp = document.getElementById('replay').getBoundingClientRect(), a0 = T + vh * 0.12, b0 = Math.max(a0 + 2, rp.top + y0 - vh * 0.62), b1 = Math.max(b0 + 2, rp.bottom + y0 - vh * 0.55);
        key(b0, 5, { z: -3.4, x: 1.75, y: 0.10, sx: 0.60 }); key(b1, 5, { z: -3.4, x: 1.75, y: 0.10, sx: 0.60 });
        RKEY = [a0 + (b0 - a0) * 0.3, b0];
      }
      key(n === NR - 1 ? max : E - vh * 1.06, n, IN[n][1]);
    }
    K.sort(function (p, q) { return p.y - q.y; });
    KEYS = K;
  }
  var FK = ['x', 'h', 'yaw', 'pitch', 'roll', 'sx'], CAM = null;
  function pose(y) {
    var K = KEYS, n = 0, o = {}; while (n < K.length - 2 && y > K[n + 1].y) n++;
    var a = K[n], b = K[n + 1], u = Math.max(0, Math.min(1, (y - a.y) / Math.max(1, b.y - a.y))), s = u * u * (3 - 2 * u);
    o.z = a.z + (b.z - a.z) * u; FK.forEach(function (k) { o[k] = a[k] + (b[k] - a[k]) * s; });
    if (RKEY && RUN.on && y > RKEY[0]) o.z += (Math.min(o.z, RUN.z - 5 * LEN) - o.z) * ss(RKEY[0], RKEY[1], y);
    return o;
  }

  var VEL = 0, VRAW = 0, MX = 0, MY = 0, mx = 0, my = 0;
  if (G_OK) {
    ST.create({ start: 0, end: 'max', onUpdate: function (s) { VRAW = Math.min(1, Math.abs(s.getVelocity()) / 2600); } });
    ST.addEventListener('refresh', function () { KEYS = null; });
  }
  // anything that changes the page's length moves the camera's marks with it
  if (window.ResizeObserver) new ResizeObserver(function () { KEYS = null; }).observe(document.getElementById('tube'));
  if (!COARSE && MOTION) addEventListener('pointermove', function (e) { MX = e.clientX / innerWidth * 2 - 1; MY = e.clientY / innerHeight * 2 - 1; }, { passive: true });

  /* what the beam is doing where the camera stands, for anything that wants to
     follow it: n is the line's own noise, 1 jagged to 0 clean */
  FIELD.signal = function () {
    if (!CAM || !ready) return null;
    var p = Math.max(0, -CAM.z / LEN), n = Math.min(NOISE.length - 1, Math.floor(p)), u = Math.min(1, p - n), q = NOISE[n];
    return { n: Math.pow((q[0] + (q[1] - q[0]) * u) / NOISE[0][0], 0.6), v: Math.min(1, VEL), room: n, reach: n === 3 ? REACH : NOW.room === n && n < 3 ? NOW.i : -1, gates: n === 3 ? CHAPN : 99 };
  };

  var HI = { g: -9, a: 0, on: 0 };

  /* ---------- reading blocks: the picture dims behind these -- */
  var READSEL = '.scr-plate, .tagline, .presets, .eyebrow.src, #typed, .feat, .sk-hold, .st-index, .st-main, #recon, #replay, #console, .links.tx, footer';
  var READ = null, QUIET = new Float32Array(48), QN = 0;
  function quiet(vh) {
    if (!READ) READ = [].slice.call(document.getElementById('tube').querySelectorAll(READSEL));
    QN = 0;
    for (var n = 0; n < READ.length && QN < 12; n++) {
      var r = READ[n].getBoundingClientRect();
      if (r.bottom < -40 || r.top > vh + 40 || r.width < 2 || r.height < 2) continue;
      var L = r.left < 260 ? -140 : r.left;
      QUIET[QN * 4] = (L + r.right) / 2; QUIET[QN * 4 + 1] = (r.top + r.bottom) / 2; QUIET[QN * 4 + 2] = (r.right - L) / 2; QUIET[QN * 4 + 3] = r.height / 2; QN++;
    }
  }

  /* Burn: draw a heading into an offscreen canvas at the field's own
     resolution and feed it to the persistence pass, so it fades on
     the glass at the phosphor's own decay rate. */
  var burnCv = document.createElement('canvas');
  var burnCx = burnCv.getContext('2d');
  var BURN = { amt: 0 }, DEG = { v: 0 }, ACQ = { v: 0 };
  // signal acquisition: on arrival the picture rolls and hisses, then locks
  FIELD.acquire = function () {
    if (!MOTION) return;
    gsap.killTweensOf(ACQ);
    gsap.fromTo(ACQ, { v: 1 }, { v: 0, duration: 1.5, ease: 'expo.out' });
  };
  FIELD.burn = function (el) {
    if (!el || !MOTION || !W || !ready) return;
    var vw = innerWidth || 1, vh = innerHeight || 1, sx = W / vw, sy = H / vh;
    var r = el.getBoundingClientRect();
    // a ghost is what's left once the heading has gone; beside the real one it
    // would only read as double vision
    if (r.bottom > vh * 0.06 && r.top < vh) return;
    var y = Math.min(Math.max(r.top, vh * 0.12), vh * 0.6);
    var fs = parseFloat(getComputedStyle(el).fontSize) || 64;
    burnCv.width = W; burnCv.height = H;
    burnCx.clearRect(0, 0, W, H);
    burnCx.fillStyle = '#000'; burnCx.fillRect(0, 0, W, H);
    burnCx.font = Math.round(fs * sx * 1.08) + 'px Tube, "Plex Mono", monospace';
    burnCx.textBaseline = 'top';
    burnCx.fillStyle = '#fff';
    burnCx.shadowColor = '#fff'; burnCx.shadowBlur = 18 * sx;
    burnCx.fillText(el.textContent, Math.max(r.left, 24) * sx, y * sy);
    gl.bindTexture(gl.TEXTURE_2D, B.burn);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, burnCv);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gsap.killTweensOf(BURN);
    gsap.fromTo(BURN, { amt: 0.48 }, { amt: 0, duration: 1.2, ease: 'power2.in' });
  };
  FIELD.degauss = function () {
    if (!MOTION) return;
    gsap.killTweensOf(DEG);
    gsap.fromTo(DEG, { v: 1 }, { v: 0, duration: 0.95, ease: 'power2.out' });
    // the content on the glass takes the same knock, briefly
    var tube = document.getElementById('tube');
    if (tube) gsap.timeline({ onComplete: function () { gsap.set(tube, { clearProps: 'transform' }); } })
      .to(tube, { x: -7, skewX: 1.6, duration: 0.05, ease: 'none' })
      .to(tube, { x: 6, skewX: -1.2, duration: 0.06, ease: 'none' })
      .to(tube, { x: -3, skewX: 0.6, duration: 0.07, ease: 'none' })
      .to(tube, { x: 0, skewX: 0, duration: 0.16, ease: 'power2.out' });
  };


  /* ---------- drawing ---------------------------------------- */
  var VP = new Float32Array(16), t = 0;
  function mul(a, b) { var o = new Float32Array(16); for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
  var FPX = 1;
  function camera(c, asp) {
    var tall = asp < 1, fov = (tall ? 66 : 50) + VEL * 9, f = 1 / Math.tan(fov * 0.00872665), n = 0.05, r = 160;
    var sx = tall ? 0 : c.sx, sy = tall ? 0.34 * Math.min(1, Math.abs(c.sx) * 4) : 0;
    var Pm = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, -sx, -sy, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]);
    var y = c.yaw - mx * 0.030, p = c.pitch - my * 0.022, q = c.roll;
    var cy = Math.cos(y), s1 = Math.sin(y), cp = Math.cos(p), s2 = Math.sin(p), cr = Math.cos(q), s3 = Math.sin(q);
    var Ry = [cy, 0, s1, 0, 0, 1, 0, 0, -s1, 0, cy, 0, 0, 0, 0, 1], Rx = [1, 0, 0, 0, 0, cp, -s2, 0, 0, s2, cp, 0, 0, 0, 0, 1], Rz = [cr, -s3, 0, 0, s3, cr, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    var ex = c.x + mx * 0.22 + Math.sin(t * 0.23) * 0.07, ey = c.h - my * 0.12 + Math.sin(t * 0.31 + 1) * 0.05;
    var T = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -ex, -ey, -c.z, 1];
    VP = mul(mul(mul(mul(Pm, Rz), Rx), Ry), T); FPX = f * H * 0.5;
  }
  var ENV = { off: 0, mode: 0, fog0: 0, rough: 0, gain: 1 };
  function use(p) {
    gl.useProgram(p.p); var u = p.u;
    gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform1f(u.uOff, ENV.off); gl.uniform1f(u.uT, t); gl.uniform1f(u.uMode, ENV.mode); gl.uniform1f(u.uFog0, ENV.fog0);
    gl.uniform1f(u.uRough, ENV.rough); gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uPx, FPX); gl.uniform1f(u.uHi, HI.g); gl.uniform1f(u.uHiA, HI.a); if (u.uPk) gl.uniform1f(u.uPk, PICK.k); gl.uniform1f(u.uReach, REACH); gl.uniform1f(u.uGain, ENV.gain);
    if (u.uRH) { gl.uniform1fv(u.uRH, RH); gl.uniform1fv(u.uRX, RX); } if (u.uRun) gl.uniform4f(u.uRun, RUN.run, RUN.stage, RUN.pick, RUN.hit);
    return u;
  }
  var REACH = -1;
  function faces(on) {
    if (on) { gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 2); }
    else { gl.disable(gl.POLYGON_OFFSET_FILL); gl.enable(gl.BLEND); gl.depthMask(false); }
  }
  function lines(b) { use(P.line); gl.bindVertexArray(b.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, b.n); }
  function drawRoom(n, fog0, gain) {
    var b = B.room[n];
    ENV.off = -n * LEN; ENV.fog0 = fog0; ENV.gain = gain; ENV.rough = n === 0 ? 1 : 0;
    faces(true);
    if (n === 0 || n === NR - 1) {
      ENV.mode = 1; gl.uniform1f(use(P.face).uShade, 0.0); gl.bindVertexArray(B.tf); gl.drawElements(gl.TRIANGLES, B.tn, gl.UNSIGNED_INT, 0);
      faces(false); var kg = ENV.gain; ENV.gain = kg * (n ? 0.8 : 1.0); lines(B.tl); ENV.gain = kg; faces(true);
    }
    ENV.mode = [0, 11, 12, 3, 14, 5, 16][n];
    if (b.fn) { gl.uniform1f(use(P.face).uShade, 0.0); gl.bindVertexArray(b.f); gl.drawArrays(gl.TRIANGLES, 0, b.fn); }
    faces(false); glowing(n);
  }
  // everything in a room that is light rather than surface
  function glowing(n) {
    var b = B.room[n];
    lines(b.l);
    if (b.pn) { use(P.dot); gl.bindVertexArray(b.p); gl.drawArrays(gl.POINTS, 0, b.pn); }
    // this room's stretch of the signal
    var a = from[n], z = Math.min(from[n + 1], NV - 1);
    if (z > a) {
      var u = use(P.beam); gl.uniform1f(u.uW, 0.042); gl.uniform1f(u.uGain, 1);
      gl.bindVertexArray(B.beam); gl.bindBuffer(gl.ARRAY_BUFFER, B.q); attr(0, 2, 8, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, B.beamBuf); var o = a * 20;
      attr(1, 3, 20, o, 1); attr(2, 2, 20, o + 12, 1); attr(3, 3, 20, o + 20, 1); attr(4, 2, 20, o + 32, 1);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, z - a);
    }
  }
  function doorFace(n, glass) {                     // the screen between room n and n+1
    var u = P.door.u; gl.useProgram(P.door.p); gl.uniformMatrix4fv(u.uVP, false, VP);
    gl.uniform3f(u.uC, 0, 0.18, -(n + 1) * LEN); gl.uniform2f(u.uH, DOOR.w, DOOR.h); gl.uniform1f(u.uGlass, glass); gl.uniform1f(u.uT, t);
    gl.bindVertexArray(B.sq); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function drawDoorFrame(n, gain, fog0) {
    // frame geometry sits at its own origin; lift it to the door
    var keep = VP, T = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0.18, 0, 1];
    VP = mul(VP, T); ENV.mode = 0; ENV.off = -(n + 1) * LEN; ENV.gain = gain; ENV.fog0 = fog0; lines(B.room[NR].l); VP = keep;
  }

  function world() {
    var n = Math.max(0, Math.min(NR - 1, Math.floor(-CAM.z / LEN)));
    var dist = (n + 1) * LEN + CAM.z;               // to the next door
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.f); gl.viewport(0, 0, W, H);
    gl.depthMask(true); gl.stencilMask(255); gl.clearColor(0, 0, 0, 1); gl.clearStencil(0); gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.STENCIL_TEST);
    drawRoom(n, 0, 1.9);
    if (n < NR - 1) {
      // 1 mark the part of the screen we can actually see
      gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.ALWAYS, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      gl.colorMask(false, false, false, false); doorFace(n, 0);
      // 2 wipe whatever was behind it, colour and depth
      gl.colorMask(true, true, true, true); gl.stencilFunc(gl.EQUAL, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      gl.disable(gl.BLEND); gl.depthMask(true); gl.depthFunc(gl.ALWAYS); gl.depthRange(1, 1); doorFace(n, 0);
      gl.depthRange(0, 1); gl.depthFunc(gl.LEQUAL);
      // 3 draw the next room inside it, lit as a picture rather than as a far place
      var near = 1 - ss(0, 14, dist);
      drawRoom(n + 1, dist * 0.92, 1.9);
      if (n + 1 < NR - 1) drawDoorFrame(n + 1, 0.7, dist * 0.92);
      gl.disable(gl.DEPTH_TEST); doorFace(n, 0.030 * (1 - near)); gl.enable(gl.DEPTH_TEST);
      // 4 whatever of this room floats in front of the screen goes back over the picture
      ENV.off = -n * LEN; ENV.fog0 = 0; ENV.gain = 1.9; ENV.rough = n === 0 ? 1 : 0; ENV.mode = [0, 11, 12, 3, 14, 5, 16][n];
      glowing(n);
      gl.disable(gl.STENCIL_TEST);
      drawDoorFrame(n, 1.8, dist * 0.8);
    }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    // hiss as the camera passes through the glass
    var d = Math.min(Math.abs(dist), n ? Math.abs(CAM.z + n * LEN) : 99); return Math.exp(-d * d * 0.5) * 0.22;
  }

  function full(p) { gl.useProgram(p.p); gl.bindVertexArray(B.full); return p.u; }
  function tex(unit, tx, loc) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tx); gl.uniform1i(loc, unit); }
  function blur(src, dst, dx, dy, knee) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, dst.w, dst.h);
    var u = full(P.blur); tex(0, src.t, u.uTex); gl.uniform2f(u.uDir, dx / dst.w, dy / dst.h); gl.uniform1f(u.uKnee, knee); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function knot(y, vh) {
    // the knot comes undone from its tail as you leave the hero
    var un = ss(0.02, 0.95, y / vh), jit = ACQ.v * ACQ.v, R0 = 1.42;
    if (un >= 1 && knot.done) return;
    for (var n = 0; n < UNW; n++) {
      var u = n / (UNW - 1), k = knotAt(u, t, jit), f = ss(0, 1, un * 2.1 - (1 - u) * 1.1), p = path[n];
      var swing = Math.sin(f * 3.14159) * 0.5;
      BEAM[n * 5] = KN[0] + k[0] * R0 + (p[0] - KN[0] - k[0] * R0) * f + swing * k[1];
      BEAM[n * 5 + 1] = KN[1] + k[1] * R0 + (p[1] - KN[1] - k[1] * R0) * f;
      BEAM[n * 5 + 2] = KN[2] + k[2] * R0 + (p[2] - KN[2] - k[2] * R0) * f;
      BEAM[n * 5 + 3] = 0.012 + 0.10 * jit + (p[3] - 0.012) * f;
      BEAM[n * 5 + 4] = 0.55 + 0.75 * (k[2] * 0.5 + 0.5) + (1 - 0.55 - 0.75 * (k[2] * 0.5 + 0.5)) * f;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, B.beamBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, BEAM.subarray(0, UNW * 5));
    knot.done = un >= 1;
  }

  var t0 = performance.now(), last = t0, running = true, queued = false, lost = false;
  function frame(now) {
    queued = false; if (!running) return;
    if (!ready) { init(); document.documentElement.classList.add('world'); }
    if (stale) { stale = false; build(); }
    if (!KEYS) { measure(); READ = null; }
    t = (now - t0) / 1000 * (REDUCE ? 0.25 : 1);
    var dt = Math.min(Math.max((now - last) / 1000, 0.001), 0.1); last = now;
    VEL += (VRAW - VEL) * (1 - Math.exp(-dt * 9)); VRAW *= Math.exp(-dt * 6); if (VEL < 0.001) VEL = 0;
    var e = 1 - Math.exp(-dt * 4); mx += (MX - mx) * e; my += (MY - my) * e;
    HI.a += (HI.on - HI.a) * (1 - Math.exp(-dt * 8));
    var vh = innerHeight || 1, y = window.pageYOffset || 0, goal = pose(y);
    if (!CAM || REDUCE) CAM = goal;
    else { var g = 1 - Math.exp(-dt * 7.5); CAM.z += (goal.z - CAM.z) * g; FK.forEach(function (k) { CAM[k] += (goal[k] - CAM[k]) * g; }); }
    var lz = -(CAM.z + 3 * LEN); REACH = lz > 0 ? Math.floor((lz + 7.3 + GATE0) / GATED) : -1;
    camera(CAM, W / H); knot(y, vh); quiet(vh);
    follow(y, Math.max(0, Math.min(NR - 1, Math.floor(-CAM.z / LEN))));
    var hiss = world();

    var prev = acc[cur], next = acc[1 - cur]; cur = 1 - cur;
    gl.bindFramebuffer(gl.FRAMEBUFFER, next.f); gl.viewport(0, 0, W, H);
    var u = full(P.pers); tex(0, scene.t, u.uScene); tex(1, prev.t, u.uPrev); tex(2, B.burn, u.uBurn);
    gl.uniform1f(u.uDecay, Math.pow(0.885, dt * 60)); gl.uniform1f(u.uFloor, FLOOR * dt * 60); gl.uniform1f(u.uBurnAmt, BURN.amt); gl.drawArrays(gl.TRIANGLES, 0, 3);
    blur(next, glow[1], 1, 0, 0.35); blur(glow[1], glow[0], 0, 1, 0); blur(glow[0], glow[3], 1.2, 0, 0); blur(glow[3], glow[2], 0, 1.2, 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    u = full(P.pres); tex(0, next.t, u.uTex); tex(1, glow[0].t, u.uB1); tex(2, glow[2].t, u.uB2); gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(u.uCss, W / (innerWidth || 1)); gl.uniform4fv(u.uQ, QUIET); gl.uniform1f(u.uQN, QN); gl.uniform2f(u.uRes, W, H);
    gl.uniform1f(u.uT, t); gl.uniform3fv(u.uTint, TINT); gl.uniform1f(u.uVel, VEL * 0.6); gl.uniform1f(u.uDeg, DEG.v); gl.uniform1f(u.uAcq, Math.max(ACQ.v, hiss * 0.0)); gl.uniform1f(u.uHiss, hiss);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    tick();
  }
  function tick() { if (!queued && running) { queued = true; requestAnimationFrame(frame); } }

  // a lost context takes every buffer with it: start again from the lists above
  cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; running = false; }, false);
  cv.addEventListener('webglcontextrestored', function () {
    lost = false; ready = false; scene = null; acc = [null, null]; glow = [null, null, null, null]; stale = true; knot.done = false; running = !document.hidden; tick();
  }, false);
  document.addEventListener('visibilitychange', function () { running = !document.hidden && !lost; if (running) { last = performance.now(); tick(); } });

  tick();
  setTimeout(function () { cv.classList.add('lit'); }, 120);
  if (window.__reapplyTheme) window.__reapplyTheme();

  /* Frame-budget governor: step the resolution down while the device can't keep up. */
  var gS = performance.now(), gF = 0, gN = 0;
  (function govern() {
    gF++; var el = performance.now() - gS;
    if (el > 1500) {
      if (el < 4000 && gF / (el / 1000) < 48 && scale > MIN) { scale = Math.max(MIN, scale * 0.8); stale = true; }
      gS = performance.now(); gF = 0; if (++gN > 8) return;
    }
    requestAnimationFrame(govern);
  })();
};
