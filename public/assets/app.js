/* ==========================================================
   PHOSPHOR — portfolio runtime
   One dependency, self-hosted: GSAP + ScrollTrigger (assets/vendor).
   No network calls. No storage.
   ========================================================== */
(function () {
  'use strict';

  // Honour the visitor's motion preference unless <html data-motion="force">
  // is set, in which case everyone sees the same thing. Single switch, in
  // index.html - see the comment on the <html> tag.
  var FORCE_MOTION = document.documentElement.getAttribute('data-motion') === 'force';
  var REDUCE = !FORCE_MOTION && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var COARSE = matchMedia('(pointer: coarse)').matches;

  // GSAP + ScrollTrigger are self-hosted in assets/vendor and load first.
  // Without them the page still renders, just in its finished state.
  var gsap = window.gsap, ST = window.ScrollTrigger;
  var G_OK = !!(gsap && ST);
  var MOTION = G_OK && !REDUCE;
  if (G_OK) { gsap.registerPlugin(ST); ST.config({ ignoreMobileResize: true }); }
  // responsive motion is built per layout and reverted when the layout changes
  var MM = MOTION ? gsap.matchMedia() : null;
  var BP = { wide: '(min-width:1100px)', narrow: '(max-width:1099.98px)' };
  // channel shutter shared by the boot hand-over and scroll tuning (section 11b)
  var TUNE = { boot: 0, apply: function () {} };
  // hooks into the field: burn a heading into the phosphor, degauss, story sync
  var FIELD = { burn: function () {}, degauss: function () {}, acquire: function () {}, scope: 0 };


  /* ========================================================
     0. THEME
        amber | green | ice. Rotates on each visit; click a
        name to override for this session. No storage (strict
        CSP), so 'each visit' is exactly what you get.
     ======================================================== */
  (function theme() {
    var mount = document.getElementById('theme');
    var THEMES = [
      { id: 'amber', label: 'amber',  tint: [1.0, 0.615, 0.10] },
      { id: 'green', label: 'green',  tint: [0.23, 0.91, 0.42] },
      { id: 'ice',   label: 'ice',    tint: [0.23, 0.85, 1.0]  }
    ];

    function apply(id) {
      var t = THEMES.filter(function (x) { return x.id === id; })[0] || THEMES[0];
      if (t.id === 'amber') document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', t.id);
      if (window.__setFieldTint) window.__setFieldTint(t.tint[0], t.tint[1], t.tint[2]);
      if (mount) [].forEach.call(mount.querySelectorAll('button'), function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.id === t.id));
      });
    }

    // rotate per visit: step an index kept only in the URL hash-free way -
    // derive from a lightweight rotating value so consecutive loads differ.
    var order = ['amber', 'green', 'ice'];
    var pick = order[Math.floor(Math.random() * order.length)];
    window.__reapplyTheme = function () { apply(pick); };

    if (mount) {
      THEMES.forEach(function (t, i) {
        if (i) { var s = document.createElement('span'); s.className = 'sep'; s.textContent = '/'; mount.appendChild(s); }
        var b = document.createElement('button');
        b.type = 'button'; b.textContent = t.label; b.dataset.id = t.id;
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', function () { apply(t.id); });
        mount.appendChild(b);
      });
    }
    apply(pick);
  })();

  /* ========================================================
     1. SCAN FIELD — WebGL2, three passes
        A scene   : perspective lattice + travelling scan sweep
        B persist : accum = max(scene, prev * decay)  [phosphor]
        C present : barrel curve, halation, grille, noise
     ======================================================== */
  (function scanField() {
    var cv = document.getElementById('field');
    if (!cv) return;

    var gl = cv.getContext('webgl2', {
      antialias: false, alpha: true, premultipliedAlpha: false,
      depth: false, stencil: false, powerPreference: 'low-power',
      failIfMajorPerformanceCaveat: false
    });
    if (!gl) return;                     // CSS glass layer still carries the look

    var VERT = ['#version 300 es',
      'in vec2 a; out vec2 v;',
      'void main(){ v = a*0.5+0.5; gl_Position = vec4(a,0.,1.); }'].join('\n');

    /* Six channel programmes share one scene shader. Each screen row
       belongs to whichever section is behind it, so the background
       changes exactly at the content's own section boundary, and that
       boundary is drawn as the electron beam rewriting the screen. */
    var SCENE = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform vec2 uRes; uniform float uT; uniform float uVel;
uniform float uDense; uniform float uSweep; uniform float uHoriz;
uniform vec4 uSeg[128]; uniform float uSegZ[128]; uniform float uSegN; uniform float uWire; uniform vec3 uWC;
uniform float uProg[3]; uniform vec2 uSeam; uniform float uScope;
uniform sampler2D uGlyph;
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float ASP(){ return uRes.x / uRes.y; }
/* antialiased line: d distance, w half-width, f pixel footprint, all in one
   unit. Lines thinner than a pixel get dimmer instead of breaking up. */
float ln(float d, float w, float f){
  float e = max(w, f * 0.5);
  return (1.0 - smoothstep(e - f * 0.5, e + f, d)) * min(1.0, w / e);
}
float sq(float x){ return x * x; }
/* fixed stars above the horizon, a few of them breathing */
float stars(vec2 p, float horizon){
  if(p.y < horizon + 0.02) return 0.0;
  vec2 g = p * 26.0, c = floor(g);
  float h = hash(c + 11.0);
  if(h < 0.90) return 0.0;
  vec2 o2 = vec2(hash(c + 3.0), hash(c + 5.0)) * 0.7 + 0.15;
  float d = length(g - c - o2) / 26.0;
  float m = 0.25 + 0.75 * hash(c + 8.0);
  float tw = 0.75 + 0.25 * sin(uT * (0.6 + m) + h * 90.0);
  return exp(-sq(d * uRes.y / 1.15)) * m * tw * 0.8 * smoothstep(0.02, 0.16, p.y - horizon);
}
float skyglow(float y){ y = abs(y); return exp(-y * 26.0) * 0.26 + exp(-y * 7.0) * 0.075; }

float grid(vec2 p, float horizon){
  float I = 0.0;
  float scroll = uT * 0.55;
  float sweepZ = scroll + mod(uT * 7.0 * uSweep, 62.0) + 1.5;
  if(p.y < horizon){
    float d = 1.0 / (horizon - p.y);
    vec2  g = vec2(p.x * d * 0.9, d + scroll) * uDense;
    vec2  fp = vec2(d * 0.9, d * d) / uRes.y * uDense;      // pixel footprint on the floor
    float fade = exp(-d * 0.055) * 0.95;
    vec2  fr = abs(fract(g) - 0.5);
    float lw = 0.0075 + d * 0.0006;
    I += max(ln(fr.x, lw, fp.x), ln(fr.y, lw, fp.y)) * fade * 0.62;
    I += (exp(-fr.x * 26.0) + exp(-fr.y * 26.0)) * fade * 0.05 * exp(-d * 0.12);
    // nodes sit where the lines cross
    vec2  nc = floor(g), lp = fract(g) - 0.5;
    float h  = hash(nc);
    if(h > 0.80){
      float dn = length(lp / max(vec2(1.0), fp * 14.0));
      float dz = nc.y + 0.5 - sweepZ * uDense;
      float lit = exp(-dz * dz * 0.7);
      float idle = 0.35 + 0.3 * sin(uT * 2.2 + h * 40.0);
      I += (ln(dn, 0.026, max(fp.x, fp.y)) * 1.1 + exp(-dn * 22.0) * 0.22) * fade * (idle + lit * 3.4);
    }
    float dzb = g.y - sweepZ * uDense;
    I += exp(-dzb * dzb * 1.6) * fade * 0.55 + exp(-dzb * dzb * 0.06) * fade * 0.09;
  }
  I += skyglow(p.y - horizon) + stars(p, horizon);
  return I;
}

/* 1 - capabilities: flying through a crystal. Two families of planes cut a
   cubic lattice; each pixel's ray meets them and finds the nearest bond and
   the nearest atom, so the parallax between near and far cells is true. */
float lattice(vec2 p){
  float yw = 0.52 + 0.20 * sin(uT * 0.05), pt = 0.26 + 0.10 * sin(uT * 0.037 + 1.0);
  vec3 rd = normalize(vec3(p, 1.05));
  rd.yz = mat2(cos(pt), -sin(pt), sin(pt), cos(pt)) * rd.yz;
  rd.xz = mat2(cos(yw), -sin(yw), sin(yw), cos(yw)) * rd.xz;
  vec3 ro = vec3(0.35 + uT * 0.03, 0.5, uT * 0.09);
  float I = 0.0, pxa = 1.0 / uRes.y;
  for(int k = 0; k < 2; k++){
    // k 0: planes facing z (bonds along x and y, atoms); k 1: planes facing x (bonds along z)
    vec3 o3 = k == 0 ? ro : ro.zyx, d3 = k == 0 ? rd : rd.zyx;
    float sg = d3.z < 0.0 ? -1.0 : 1.0;
    if(abs(d3.z) < 0.02) continue;
    float z0 = sg > 0.0 ? ceil(o3.z) : floor(o3.z);
    for(int i = 0; i < 8; i++){
      float t = (z0 + float(i) * sg - o3.z) / d3.z;
      if(t > 9.0) break;
      vec2 q = o3.xy + d3.xy * t;
      vec2 c = floor(q + 0.5), f = abs(q - c);
      float fp = t * pxa / max(abs(d3.z), 0.25);
      float fog = exp(-t * 0.30) * smoothstep(0.7, 2.4, t) * 1.25;
      if(k == 0){
        I += (ln(f.x, 0.0035, fp) + ln(f.y, 0.0035, fp)) * fog * 0.55;
        float h = hash(c + (z0 + float(i) * sg) * 7.3);
        float on = h > 0.86 ? 1.6 + 1.3 * sin(uT * 1.7 + h * 60.0) : 0.55;
        float r = length(q - c);
        I += (ln(r, 0.022, fp) * 1.2 + exp(-r * 24.0) * 0.20) * fog * on;
        // a charge running along a bond
        float run = fract(uT * 0.22 + h * 9.0) * 2.0 - 0.5;
        if(h > 0.62) I += ln(f.y, 0.005, fp) * exp(-sq((fract(q.x) - run) * 9.0)) * fog * 1.5;
      } else {
        I += ln(f.y, 0.0035, fp) * fog * 0.55;
      }
    }
  }
  return I;
}

/* 2 - story: an oscilloscope screen whose trace moves with the timeline */
float wave(float x){
  float ph = uScope * 14.0;
  float y = 0.045 * sin(x * 8.0 + ph * 2.2 + uT * 0.22) - 0.03;
  float u = fract((x / ASP() + 0.5) * 2.5 - ph * 0.35) - 0.5;
  y += 0.20 * exp(-pow(u / 0.016, 2.0)) - 0.10 * exp(-pow((u - 0.03) / 0.02, 2.0));
  return y;
}
float scope(vec2 p){
  float asp = ASP(), I = 0.0;
  vec2 g = vec2((p.x / asp + 0.5) * 10.0, (p.y + 0.5) * 8.0);
  vec2 dI = abs(g - floor(g + 0.5));
  vec2 px = vec2(10.0 / uRes.x, 8.0 / uRes.y);
  I += (ln(dI.x, px.x * 0.5, px.x) + ln(dI.y, px.y * 0.5, px.y)) * 0.11;
  vec2 m = abs(g * 5.0 - floor(g * 5.0 + 0.5)) / 5.0;
  I += ln(m.x, px.x * 0.5, px.x) * step(abs(p.y), 0.007) * 0.30;
  I += ln(m.y, px.y * 0.5, px.y) * step(abs(p.x), 0.007) * 0.30;
  float e = 0.002;
  float dy = (wave(p.x + e) - wave(p.x - e)) / (2.0 * e);
  float sl = sqrt(1.0 + dy * dy);
  float d = abs(p.y - wave(p.x)) / sl;
  // a real beam is brightest where it moves slowest, faint on the fast edges
  float dwell = 0.45 + 0.75 / (1.0 + dy * dy * 0.12);
  I += (ln(d, 0.0013, 1.0 / uRes.y) * 1.05 + exp(-d * 120.0) * 0.20 + exp(-d * 26.0) * 0.05) * dwell;
  float bx = fract(uT * 0.32) * asp - asp * 0.5;
  float tail = p.x < bx ? exp((p.x - bx) * 3.2) : 0.0;
  I += (ln(d, 0.0016, 1.0 / uRes.y) * 1.1 + exp(-d * 80.0) * 0.18) * tail;
  I += exp(-sq(length(vec2(p.x - bx, (p.y - wave(bx)))) * 190.0)) * 1.7;
  return I;
}

/* 3 - recon: a plan-position radar. The sweep paints terrain clutter and
   contacts, and everything it paints fades until the next pass. */
float vnoise(vec2 x);
float radar(vec2 p){
  float asp = ASP(), px = 1.0 / uRes.y, I = 0.0;
  vec2 c = asp > 1.0 ? vec2(asp * 0.24, -0.02) : vec2(0.0, 0.06);
  vec2 q = p - c; float r = length(q), R = asp > 1.0 ? 0.46 : 0.40;
  float a = atan(q.y, q.x);
  float deg = a / 6.2832 * 360.0;
  if(r < R){
    float rg = r / R * 5.0;
    I += ln(abs(fract(rg + 0.5) - 0.5) * R / 5.0, px * 0.5, px) * 0.20;
    I += ln(abs(fract(deg / 30.0 + 0.5) - 0.5) * r * 0.5236, px * 0.5, px) * 0.10 * smoothstep(0.02, 0.10, r);
    float da = mod(a + uT * 0.9, 6.2832);                 // clockwise, as radars turn
    float after = exp(-da * 1.15);
    vec2 w = q * 9.0;
    float n = vnoise(w + 4.0) * 0.6 + vnoise(w * 2.3) * 0.3 + vnoise(w * 6.1) * 0.22;
    float clutter = smoothstep(0.60, 0.80, n + 0.10 * (r / R)) * (0.55 + 0.45 * vnoise(q * 160.0));
    I += clutter * after * 0.60 * smoothstep(0.02, 0.08, r);
    I += exp(-da * 5.0) * 0.16 + ln(da * r, px, px) * 0.9 * step(da, 1.0);
    for(int i = 0; i < 6; i++){
      float fi = float(i);
      float ba = hash(vec2(fi, 2.0)) * 6.2832 + uT * 0.012 * (hash(vec2(fi, 6.0)) - 0.5);
      float br = (0.25 + 0.65 * hash(vec2(fi, 4.0))) * R;
      vec2 bq = q - vec2(cos(ba), sin(ba)) * br;
      float bd = mod(ba + uT * 0.9, 6.2832);
      I += (exp(-sq(length(bq) * 190.0)) * 1.8 + exp(-length(bq) * 60.0) * 0.18) * exp(-bd * 0.55);
      vec2 ab = abs(bq);                                   // tracking bracket
      float bx = max(ab.x, ab.y);
      if(hash(vec2(fi, 9.0)) > 0.45)
        I += ln(abs(bx - 0.016), px * 0.5, px) * step(0.009, min(ab.x, ab.y)) * 0.65;
    }
  }
  // bearing ring
  float tick = mod(floor(deg / 5.0 + 0.5), 6.0) < 0.5 ? 0.020 : 0.010;
  if(r > R && r < R + tick) I += ln(abs(fract(deg / 5.0 + 0.5) - 0.5) * r * 0.08727, px * 0.6, px) * 0.45;
  I += ln(abs(r - R), px * 0.8, px) * 0.75;
  return I * (asp > 1.0 ? 1.0 : 0.75);
}

/* 4 - replay and console: a log scrolling past behind the glass, in the
   page's own terminal face. Two depths; characters change as they fall. */
float rainL(vec2 px, float ch, float seed){
  vec2 g = vec2(px.x / (ch * 0.55), px.y / ch);
  vec2 cell = floor(g), f = fract(g);
  float h = hash(vec2(cell.x, seed));
  if(h < 0.50) return 0.0;
  float span = 34.0 + 60.0 * hash(vec2(cell.x, seed + 1.0));
  float head = mod(uT * (2.5 + 7.0 * hash(vec2(cell.x, seed + 2.0))) + h * 400.0, span + uRes.y / 6.0);
  float dist = floor(head) - cell.y;
  if(dist < 0.0 || dist > 30.0) return 0.0;
  float swap = floor(uT * 0.22 + hash(cell) * 9.0);
  float gi = floor(hash(cell + swap * 0.31 + seed) * 64.0);
  vec2 uv = (vec2(mod(gi, 16.0), floor(gi / 16.0)) + clamp(f, 0.02, 0.98)) / vec2(16.0, 4.0);
  float m = texture(uGlyph, uv).r;
  return m * (exp(-dist * 0.12) * 0.60 + (dist < 1.0 ? 1.4 : 0.0));
}
float rain(vec2 p){
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float k = uRes.y / 900.0; k = ASP() > 1.0 ? k : k * 1.15;
  return rainL(px, 26.0 * k, 3.0) * 0.85 + rainL(px + 7.0, 15.0 * k, 21.0) * 0.34;
}

/* 5 - contact: the sign-off test card over a sinking floor */
float card(vec2 p){
  float asp = ASP(), px = 1.0 / uRes.y;
  float I = grid(p, uHoriz) * 0.75;
  vec2 c = asp > 1.0 ? vec2(asp * 0.27, 0.16) : vec2(0.0, 0.27);
  vec2 q = p - c; float r = length(q), R = asp > 1.0 ? 0.25 : 0.18, bars = asp > 1.0 ? 1.0 : 0.45;
  if(r < R) I *= smoothstep(R * 0.2, R * 1.1, r) * 0.6;
  float a = atan(q.y, q.x);
  // castellated rim, as on a broadcast card
  float seg = step(0.5, fract(a / 6.2832 * 48.0));
  I += seg * step(R * 0.965, r) * step(r, R) * 0.55;
  I += ln(abs(r - R), px * 0.7, px) * 0.9 + ln(abs(r - R * 0.965), px * 0.5, px) * 0.5;
  if(r < R * 0.965){
    vec2 cr = abs(fract(q / (R * 0.25) + 0.5) - 0.5) * R * 0.25;
    I += max(ln(cr.x, px * 0.5, px), ln(cr.y, px * 0.5, px)) * 0.16;
    vec2 b = q / R;
    if(abs(b.x) < 0.75 && b.y > 0.25 && b.y < 0.5) I += (floor((b.x + 0.75) / 0.1875) + 0.5) / 8.0 * 0.62 * bars;
    if(abs(b.x) < 0.75 && b.y < -0.25 && b.y > -0.5){       // resolution gratings, coarse to fine
      float s = floor((b.x + 0.75) / 0.3);
      float fr = 24.0 + s * 18.0;
      I += (0.5 + 0.5 * cos(b.x * fr * 3.1416)) * 0.50 * min(1.0, 2.2 / (fr * px / R * 3.1416 * 2.2 + 1.0) * 0.5 + 0.3);
    }
    float rr = r / R;
    I += ln(abs(rr - 0.2) * R, px * 0.7, px) * 0.8;
    if(rr < 0.2) I += (0.5 + 0.5 * cos(a * 24.0)) * 0.55 * smoothstep(0.0, 0.08, rr);
  }
  return I;
}

/* 6 - hero: a ridge-line terrain flying toward the viewer. Each row is a
   signal trace; rows nearer the camera hide the ones behind them, and the
   beam lights one row at a time as it sweeps out to the horizon. */
float vnoise(vec2 x){
  vec2 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
// value and its slope along x, from the same four hashes
vec2 vnoised(vec2 x){
  vec2 i = floor(x), f = fract(x), u = f * f * (3.0 - 2.0 * f);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  float l = mix(a, c, u.y), r = mix(b, d, u.y);
  return vec2(mix(l, r, u.x), (r - l) * 6.0 * f.x * (1.0 - f.x));
}
float ridges(vec2 p){
  float horizon = uHoriz, I = 0.0, pxa = 1.0 / uRes.y;
  float travel = uT * 0.42;
  float sweep = mod(uT * 4.5, 24.0) + 1.0;
  bool hit = false;
  for(int k = 0; k < 46; k++){
    float fk = float(k);
    float zr = 0.95 + (fk + 1.0 - fract(travel)) * 0.42;
    float id = fk + floor(travel);
    float s = 1.0 / zr;
    if(p.y > horizon + s * 0.22 + 0.03) continue;    // above any crest this row can reach
    float wx = p.x * zr * 0.9;
    float ex = wx - 1.05, e2 = wx + 2.2;
    float g1 = exp(-ex * ex * 0.32), g2 = 0.25 * exp(-e2 * e2 * 0.5);
    float env = g1 + g2, denv = -0.64 * ex * g1 - e2 * g2;
    vec2 n1 = vnoised(vec2(wx * 1.25, id * 0.511)), n2 = vnoised(vec2(wx * 3.4, id * 1.337));
    float nn = 0.62 * n1.x + 0.38 * n2.x, dn = 0.775 * n1.y + 1.292 * n2.y;
    float b = env * nn, db = denv * nn + env * dn;
    vec2 n3 = zr < 7.0 ? vnoised(vec2(wx * 7.0, id * 2.3)) : vec2(0.5, 0.0);
    float sink = smoothstep(1.1, 3.4, zr);            // rows settle as they reach the camera
    float h = (b * b * 1.15) * sink + 0.03 * n3.x;
    float slope = 0.9 * (2.3 * b * db * sink + 0.21 * n3.y);
    float d = p.y - (horizon - (1.0 - h) * s);
    float dl = abs(d) / sqrt(1.0 + slope * slope);
    float fade = exp(-zr * 0.075) * smoothstep(0.95, 1.7, zr);
    float lit = exp(-sq(zr - sweep) * 0.9);
    float crest = smoothstep(0.05, 0.75, h);
    I += ln(dl, 0.0009 + s * 0.0009, pxa) * fade * (0.68 + crest * 0.80 + lit * 1.5);
    I += exp(-dl * 85.0) * fade * (0.05 + crest * 0.09 + lit * 0.16);
    if(d < 0.0){
      // the face below the crest catches light and falls off downhill
      I += exp(d * (9.0 + zr * 3.0)) * fade * (0.025 + crest * 0.12 + lit * 0.08) * (0.65 + 0.35 * clamp(-slope, -1.0, 1.0));
      hit = true; break;
    }
  }
  if(!hit) I += skyglow(p.y - horizon) + stars(p, horizon);
  else I += skyglow(p.y - horizon) * 0.5;
  return I;
}

float run(float id, vec2 p){
  if(id < 0.5) return grid(p, uHoriz);
  if(id < 1.5) return lattice(p);
  if(id < 2.5) return scope(p);
  if(id < 3.5) return radar(p);
  if(id < 4.5) return rain(p);
  if(id < 5.5) return card(p);
  return ridges(p);
}

void main(){
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float sy = 1.0 - v.y;
  float id = sy < uSeam.x ? uProg[0] : (sy < uSeam.y ? uProg[1] : uProg[2]);
  float I = run(id, p);
  for(int k = 0; k < 2; k++){
    float sk = k == 0 ? uSeam.x : uSeam.y;
    float pa = k == 0 ? uProg[0] : uProg[1];
    float pb = k == 0 ? uProg[1] : uProg[2];
    if(sk > 0.0 && sk < 1.0 && abs(pa - pb) > 0.5){
      float d = (sy - sk) * uRes.y;
      float flick = 0.7 + 0.3 * hash(vec2(floor(gl_FragCoord.x / 3.0), floor(uT * 30.0)));
      I += (exp(-d * d * 0.22) * 1.5 + exp(-abs(d) * 0.07) * (0.10 + uVel * 0.5)) * flick;
      if(d > 0.0 && d < 70.0){
        float row = floor(gl_FragCoord.y / 2.0);
        I += step(0.94, hash(vec2(row, floor(uT * 14.0)))) * exp(-d * 0.045) * 0.55;
      }
    }
  }
  if(uWire > 0.01 && length(p - uWC.xy) < uWC.z){
    float core = 0.0, halo = 0.0, pxa = 1.0 / uRes.y;
    for(int i = 0; i < 128; i++){
      if(float(i) >= uSegN) break;
      vec4 sg = uSeg[i];
      vec2 pa = p - sg.xy, ba = sg.zw - sg.xy;
      float d = length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-7), 0.0, 1.0));
      float z = uSegZ[i];                                  // 0 far side, 1 near side
      core = max(core, ln(d, 0.0009 + 0.0013 * z, pxa) * (0.24 + 1.15 * z * z));
      halo = max(halo, exp(-d * 95.0) * (0.05 + 0.26 * z));
    }
    I += (core + halo) * uWire;
  }
  o = vec4(vec3(I), 1.0);
}`;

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
  o = vec4(vec3(max(s, p)), 1.0);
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
uniform vec3 uTint; uniform float uDeg; uniform float uAcq; uniform float uCss;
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
  float kl = mix(0.30, 1.0, q), kg = mix(0.60, 1.0, q);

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
  col += (hash(gl_FragCoord.xy * 0.5 + uT * 60.0) - 0.4) * 0.42 * uAcq * uTint;
  float vg = pow(max(16.0 * uv.x * uv.y * (1.0 - uv.x) * (1.0 - uv.y), 0.0), 0.22);
  col *= clamp(vg, 0.0, 1.0);
  o = vec4(max(col, 0.0), 1.0);
}`;

    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s));
      return s;
    }
    function prog(frag) {
      var p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, frag));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.warn(gl.getProgramInfoLog(p));
      return p;
    }

    var pScene = prog(SCENE), pPers = prog(PERSIST), pBlur = prog(BLUR), pPres = prog(PRESENT);
    var U = {
      sceneRes: gl.getUniformLocation(pScene, 'uRes'),
      sceneT:   gl.getUniformLocation(pScene, 'uT'),
      sceneVel: gl.getUniformLocation(pScene, 'uVel'),
      sceneDen: gl.getUniformLocation(pScene, 'uDense'),
      sceneSwp: gl.getUniformLocation(pScene, 'uSweep'),
      sceneHor: gl.getUniformLocation(pScene, 'uHoriz'),
      sceneSeg: gl.getUniformLocation(pScene, 'uSeg'),
      sceneSgN: gl.getUniformLocation(pScene, 'uSegN'),
      sceneWir: gl.getUniformLocation(pScene, 'uWire'),
      sceneWC:  gl.getUniformLocation(pScene, 'uWC'),
      sceneProg: gl.getUniformLocation(pScene, 'uProg'),
      sceneSeam: gl.getUniformLocation(pScene, 'uSeam'),
      sceneScp:  gl.getUniformLocation(pScene, 'uScope'),
      sceneSZ:   gl.getUniformLocation(pScene, 'uSegZ'),
      sceneGl:   gl.getUniformLocation(pScene, 'uGlyph'),
      persF:    gl.getUniformLocation(pPers, 'uFloor'),
      blurTex:  gl.getUniformLocation(pBlur, 'uTex'),
      blurDir:  gl.getUniformLocation(pBlur, 'uDir'),
      blurKnee: gl.getUniformLocation(pBlur, 'uKnee'),
      presB1:   gl.getUniformLocation(pPres, 'uB1'),
      presB2:   gl.getUniformLocation(pPres, 'uB2'),
      presCss:  gl.getUniformLocation(pPres, 'uCss'),
      presQ:    gl.getUniformLocation(pPres, 'uQ'),
      presQN:   gl.getUniformLocation(pPres, 'uQN'),
      persB:    gl.getUniformLocation(pPers, 'uBurn'),
      persBA:   gl.getUniformLocation(pPers, 'uBurnAmt'),
      presDeg:  gl.getUniformLocation(pPres, 'uDeg'),
      presAcq:  gl.getUniformLocation(pPres, 'uAcq'),
      persS:    gl.getUniformLocation(pPers, 'uScene'),
      persP:    gl.getUniformLocation(pPers, 'uPrev'),
      persD:    gl.getUniformLocation(pPers, 'uDecay'),
      presTex:  gl.getUniformLocation(pPres, 'uTex'),
      presRes:  gl.getUniformLocation(pPres, 'uRes'),
      presT:    gl.getUniformLocation(pPres, 'uT'),
      presTint: gl.getUniformLocation(pPres, 'uTint'),
      presVel:  gl.getUniformLocation(pPres, 'uVel')
    };

    var vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    var vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    /* Half-float light. In 8 bits a faint trail rounds back up to itself and
       never fades; in 16 it reaches black, and overdriven lines keep headroom. */
    var HALF = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    var FLOOR = HALF ? 0.0006 : 0.0045;
    function target(w, h) {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      if (HALF) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return { t: t, f: f, w: w, h: h };
    }
    function drop(x) { if (!x) return; gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); }

    /* Adaptive quality. Phones throttle hard; measure and back off
       rather than shipping one fixed resolution to every device. */
    // section-aware field: the tube behaves differently per section
    var MODE  = { dense: 1.0, sweep: 1.0, horiz: 0.10 };   // live, eased by GSAP
    var SECTIONS = {
      'hero':         { dense: 1.00, sweep: 1.00, horiz: 0.10 },
      'findings-sec': { dense: 1.55, sweep: 0.70, horiz: 0.07 },
      'skills-sec':   { dense: 1.25, sweep: 1.20, horiz: 0.12 },
      'trace-sec':    { dense: 0.80, sweep: 0.42, horiz: 0.03 },
      'replay-sec':   { dense: 2.00, sweep: 1.60, horiz: 0.05 },
      'contact-sec':  { dense: 0.90, sweep: 0.60, horiz: -0.06 }
    };
    // the section crossing mid-screen sets the field's target; GSAP eases toward it
    if (G_OK) Object.keys(SECTIONS).forEach(function (id) {
      var el = document.getElementById(id); if (!el) return;
      var t = SECTIONS[id];
      ST.create({ trigger: el, start: 'top center', end: 'bottom center',
        onToggle: function (s) {
          if (s.isActive) gsap.to(MODE, { dense: t.dense, sweep: t.sweep, horiz: t.horiz,
                                          duration: 1.4, ease: 'power3.out', overwrite: true });
        } });
    });

    /* Vector figure: line segments drawn INTO the scene pass, so the
       knot decays and blooms through the same phosphor pipeline. */
    var SEG = new Float32Array(128 * 4), SEGZ = new Float32Array(128);

    /* Where the solid lives. On the hero it floats top-right. Past the hero,
       on wide screens it docks into the empty margin rail, under the section
       number, so it never sits on content. Coordinates are the shader's:
       x from screen centre in units of height, y up from centre. */
    var DOCK = { x: 0, y: 0.26, r: 0.115, glow: 1 };
    var WIRE = { x: null, y: 0.26, r: 0.115, g: 1 };   // live values the shader reads
    var QT = null, LAST = {};
    function glide(k, v) {
      if (LAST[k] === v) return;                 // only retarget when the dock moves
      LAST[k] = v;
      if (QT) QT[k](v); else WIRE[k] = v;
    }
    function dockWire() {
      var vw = innerWidth || 1, vh = innerHeight || 1, asp = vw / vh;
      var pastHero = (window.pageYOffset || 0) > vh * 0.45;
      // the knot lives in the hero's reticle; past the hero the channel
      // programmes own the glass, so it fades out rather than docking
      if (vw < 720) DOCK = { x: asp * 0.22, y: 0.35, r: 0.058, glow: pastHero ? 0 : 1 };
      else          DOCK = { x: asp * 0.30, y: 0.26, r: 0.115, glow: pastHero ? 0 : 1 };
      if (WIRE.x === null) {
        WIRE.x = DOCK.x; WIRE.y = DOCK.y; WIRE.r = DOCK.r;
        if (G_OK) QT = {
          x: gsap.quickTo(WIRE, 'x', { duration: 1.0, ease: 'power3.out' }),
          y: gsap.quickTo(WIRE, 'y', { duration: 1.0, ease: 'power3.out' }),
          r: gsap.quickTo(WIRE, 'r', { duration: 1.0, ease: 'power3.out' }),
          g: gsap.quickTo(WIRE, 'g', { duration: 0.9, ease: 'power2.out' })
        };
      }
      glide('x', DOCK.x); glide('y', DOCK.y); glide('r', DOCK.r); glide('g', DOCK.glow);
    }
    var VEL = 0;                 // smoothed scroll velocity, 0..1
    var VEL_RAW = 0;             // last frame's target
    if (G_OK) {
      // one page-length trigger feeds the dock and the velocity effects
      ST.create({ start: 0, end: 'max', onUpdate: function (s) {
        VEL_RAW = Math.min(1, Math.abs(s.getVelocity()) / 2200);   // ~2.2px/ms saturates
        dockWire();
      } });
      ST.addEventListener('refresh', dockWire);
    } else {
      addEventListener('scroll', dockWire, { passive: true });
      addEventListener('resize', dockWire, { passive: true });
    }
    dockWire();

    /* The figure in the reticle is a 3D Lissajous knot - the pattern
       oscilloscopes are calibrated with. While the signal is being
       acquired its frequencies drift and it tangles; when the signal
       locks it settles into a clean 3:2:5 knot that slowly breathes. */
    function projectWire(t) {
      var N = 128;
      // sway around the figure's most legible pose rather than tumble through
      // the angles where it folds flat
      var yaw = 1.54 + 0.55 * Math.sin(t * 0.17), pit = 1.48 + 0.30 * Math.sin(t * 0.11);
      var cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pit), sx = Math.sin(pit);
      var acq = (typeof ACQ !== 'undefined') ? ACQ.v : 0;
      var jit = acq * acq;
      var fa = 3 + jit * Math.sin(t * 5.1) * 0.9;
      var fb = 2 + jit * Math.cos(t * 4.3) * 0.7;
      var fc = 5 + jit * Math.sin(t * 3.7 + 1.0) * 1.1;
      var dl = 0.77 + 0.32 * Math.sin(t * 0.08);                               // phase drift: the knot breathes
      var R = WIRE.r * 1.3 * (1 + Math.sin(t * 0.7) * 0.02);
      var px = [], py = [], pd = [];
      for (var i = 0; i <= N; i++) {
        var u = i / N * Math.PI * 2;
        var x = Math.sin(fa * u + dl), y = Math.sin(fb * u), z = Math.sin(fc * u + 0.6 + dl * 0.5);
        var x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
        var y1 = y * cx - z1 * sx; z1 = y * sx + z1 * cx;
        var pz = 1 / (2.8 - z1 * 0.9);
        pd.push(Math.max(0, Math.min(1, z1 * 0.42 + 0.5)));
        px.push(WIRE.x + x1 * R * pz * 2.0 + (Math.random() - 0.5) * 0.02 * jit);
        py.push(WIRE.y + y1 * R * pz * 2.0);
      }
      for (var k = 0; k < N; k++) {
        SEG[k * 4] = px[k]; SEG[k * 4 + 1] = py[k];
        SEG[k * 4 + 2] = px[k + 1]; SEG[k * 4 + 3] = py[k + 1];
        SEGZ[k] = (pd[k] + pd[k + 1]) / 2;
      }
      return N;
    }

        var TINT = new Float32Array([1.0, 0.615, 0.10]);   // amber default
    window.__setFieldTint = function (r, g, b) { TINT[0] = r; TINT[1] = g; TINT[2] = b; };
    // pull whatever theme CSS is already applied, so the very first frame
    // is the right colour instead of the amber default flashing through.
    (function seedTint() {
      var v = getComputedStyle(document.documentElement).getPropertyValue('--field-tint').trim();
      if (!v) return;
      var p = v.split(',').map(parseFloat);
      if (p.length === 3 && p.every(function (n) { return !isNaN(n); })) {
        TINT[0] = p[0]; TINT[1] = p[1]; TINT[2] = p[2];
      }
    })();

    var scale    = COARSE ? 0.70 : 1.0;
    var MIN      = 0.45;
    var maxDpr   = 1.5;      // light is soft: past 1.5 the extra pixels only cost frames

    var W = 0, H = 0, lastCssW = 0, lastCssH = 0;
    var scene = null, acc = [null, null], glow = [null, null, null, null], cur = 0;

    function build() {
      var dpr = Math.min(window.devicePixelRatio || 1, maxDpr) * scale;
      var w = Math.max(2, Math.floor(window.innerWidth * dpr));
      var h = Math.max(2, Math.floor(window.innerHeight * dpr));
      W = w; H = h; cv.width = W; cv.height = H;
      drop(scene); drop(acc[0]); drop(acc[1]);
      glow.forEach(drop);
      scene = target(W, H); acc = [target(W, H), target(W, H)]; cur = 0;
      var w4 = Math.max(2, W >> 2), h4 = Math.max(2, H >> 2), w16 = Math.max(2, W >> 4), h16 = Math.max(2, H >> 4);
      glow = [target(w4, h4), target(w4, h4), target(w16, h16), target(w16, h16)];
      [scene, acc[0], acc[1]].concat(glow).forEach(function (x) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, x.f); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      });
      lastCssW = window.innerWidth; lastCssH = window.innerHeight;
    }

    /* Mobile browsers fire resize every time the URL bar slides.
       Rebuilding three framebuffers on each of those stutters badly,
       so only react to a real change. */
    var rzTimer = null;
    function onResize() {
      clearTimeout(rzTimer);
      rzTimer = setTimeout(function () {
        var dw = window.innerWidth !== lastCssW;
        var dh = Math.abs(window.innerHeight - lastCssH) > 140;
        if (dw || dh) stale = true;
      }, 160);
    }
    addEventListener('resize', onResize, { passive: true });
    addEventListener('orientationchange', onResize, { passive: true });
    build();

    var t0 = performance.now();
    var lastNow = t0, stale = false;
    var running = true, queued = false, lost = false;


    cv.addEventListener('webglcontextlost', function (e) {
      e.preventDefault(); lost = true; running = false;
    }, false);
    cv.addEventListener('webglcontextrestored', function () {
      lost = false; running = !document.hidden; build(); tick();
    }, false);

    document.addEventListener('visibilitychange', function () {
      running = !document.hidden && !lost;
      if (running) tick();
    });

    /* Channel programmes. Each section owns a background programme;
       every frame we find which sections are behind the glass and where
       their edges sit, so the shader can paint each band with its own
       programme and draw the beam on the seam between them. */
    var PROGMAP = { 'hero': 6, 'findings-sec': 0, 'skills-sec': 1, 'trace-sec': 2,
                    'recon-sec': 3, 'replay-sec': 4, 'console-sec': 4, 'contact-sec': 5 };
    var CHSECS = [].slice.call(document.querySelectorAll('#tube > section.pane'));
    var PROG = new Float32Array([0, 0, 0]);
    var SEAM = new Float32Array([2, 2]);
    /* Reading blocks: the field dims behind these (see PRESENT). */
    var READ = CHSECS.map(function () { return null; });
    var READSEL = '.scr-plate, .tagline, #typed, .presets, .eyebrow.src, #findings, .f-head, #skills, .skills, .st-index, .st-main, #recon, #replay, #console, .links.tx, footer';
    var QUIET = new Float32Array(12 * 4), QN = 0;
    function quiet(i, vh) {
      var els = READ[i];
      if (!els || !els.length) els = READ[i] = [].slice.call(CHSECS[i].querySelectorAll(READSEL));
      for (var n = 0; n < els.length && QN < 12; n++) {
        var r = els[n].getBoundingClientRect();
        if (r.bottom < -60 || r.top > vh + 60 || r.width < 2 || r.height < 2) continue;
        // blocks near the left edge run to it, so no bright sliver is left beside them
        var L = r.left < 260 ? -140 : r.left;
        QUIET[QN * 4] = (L + r.right) / 2; QUIET[QN * 4 + 1] = r.top + r.height / 2;
        QUIET[QN * 4 + 2] = (r.right - L) / 2; QUIET[QN * 4 + 3] = r.height / 2;
        QN++;
      }
    }
    function bands() {
      var vh = innerHeight || 1, vis = [];
      QN = 0;
      for (var i = 0; i < CHSECS.length; i++) {
        var r = CHSECS[i].getBoundingClientRect();
        if (r.bottom > 0 && r.top < vh) { vis.push({ i: i, top: r.top / vh }); quiet(i, vh); }
      }
      if (!vis.length) return;
      var ids = vis.slice(0, 3).map(function (x) {
        var p = PROGMAP[CHSECS[x.i].id];
        return p === undefined ? 0 : p;
      });
      while (ids.length < 3) ids.push(ids[ids.length - 1]);
      PROG[0] = ids[0]; PROG[1] = ids[1]; PROG[2] = ids[2];
      SEAM[0] = vis[1] ? vis[1].top : 2;
      SEAM[1] = vis[2] ? vis[2].top : 2;
    }

    /* Glyph sheet for the replay log: 64 characters in the terminal face. */
    var glyphTex = gl.createTexture();
    function glyphs() {
      var c = document.createElement('canvas'), x = c.getContext('2d');
      var cw = 32, ch = 58, set = '0123456789abcdef<>/{}[]();:=+*#%&$_-.,!?|~^@0x1f7e9d3bGETPOSTHOK';
      c.width = cw * 16; c.height = ch * 4;
      x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '62px Tube, "Plex Mono", monospace';
      for (var i = 0; i < 64; i++) x.fillText(set.charAt(i), (i % 16 + 0.5) * cw, (Math.floor(i / 16) + 0.5) * ch);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, glyphTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.activeTexture(gl.TEXTURE0);
    }
    glyphs();
    if (document.fonts && document.fonts.load) document.fonts.load('62px Tube').then(glyphs, function () {});

    /* Burn: draw a heading into an offscreen canvas at the field's own
       resolution and feed it to the persistence pass, so it fades on
       the glass at the phosphor's own decay rate. */
    var burnCv = document.createElement('canvas');
    var burnCx = burnCv.getContext('2d');
    var burnTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, burnTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var BURN = { amt: 0 }, DEG = { v: 0 }, ACQ = { v: 0 };
    // signal acquisition: on arrival the picture rolls and hisses, then locks
    FIELD.acquire = function () {
      if (!MOTION) return;
      gsap.killTweensOf(ACQ);
      gsap.fromTo(ACQ, { v: 1 }, { v: 0, duration: 1.5, ease: 'expo.out' });
    };
    FIELD.burn = function (el) {
      if (!el || !MOTION || !W) return;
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
      gl.bindTexture(gl.TEXTURE_2D, burnTex);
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

    function draw(p, setup) { gl.useProgram(p); setup(); gl.drawArrays(gl.TRIANGLES, 0, 3); }

    function frame(now) {
      queued = false;
      if (!running) return;
      // resizing wipes the canvas, so only ever do it right before drawing
      if (stale) { stale = false; build(); }

      var t = (now - t0) / 1000 * (REDUCE ? 0.25 : 1);
      // trails fade by the clock, not by the frame, so 60, 120 and 144 Hz match
      var dt = Math.min(Math.max((now - lastNow) / 1000, 0.001), 0.1); lastNow = now;
      VEL += (VEL_RAW - VEL) * 0.18;          // attack toward target
      VEL_RAW *= 0.90;                        // target bleeds off when not scrolling
      if (VEL < 0.001) VEL = 0;

      gl.bindVertexArray(vao);
      gl.viewport(0, 0, W, H);

      gl.bindFramebuffer(gl.FRAMEBUFFER, scene.f);
      draw(pScene, function () {
        gl.uniform2f(U.sceneRes, W, H);
        gl.uniform1f(U.sceneT, t);
        gl.uniform1f(U.sceneVel, VEL);
        gl.uniform1f(U.sceneDen, MODE.dense);
        gl.uniform1f(U.sceneSwp, MODE.sweep);
        gl.uniform1f(U.sceneHor, MODE.horiz);
        var segN = projectWire(t);
        gl.uniform4fv(U.sceneSeg, SEG);
        gl.uniform1fv(U.sceneSZ, SEGZ);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, glyphTex);
        gl.uniform1i(U.sceneGl, 3);
        gl.uniform1f(U.sceneSgN, segN);
        // the solid belongs to the hero. Past it, it dims to an ambient glow on
        // wide screens so it never sits on content, and leaves entirely on phones.
        gl.uniform1f(U.sceneWir, WIRE.g);
        gl.uniform3f(U.sceneWC, WIRE.x, WIRE.y, WIRE.r * 1.9);
        bands();
        gl.uniform1fv(U.sceneProg, PROG);
        gl.uniform2f(U.sceneSeam, SEAM[0], SEAM[1]);
        gl.uniform1f(U.sceneScp, FIELD.scope);
      });

      var prev = acc[cur], next = acc[1 - cur]; cur = 1 - cur;
      gl.bindFramebuffer(gl.FRAMEBUFFER, next.f);
      draw(pPers, function () {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, scene.t);
        gl.uniform1i(U.persS, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, prev.t);
        gl.uniform1i(U.persP, 1);
        gl.uniform1f(U.persD, Math.pow(0.955, dt * 60));
        gl.uniform1f(U.persF, FLOOR * dt * 60);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, burnTex);
        gl.uniform1i(U.persB, 2);
        gl.uniform1f(U.persBA, BURN.amt);
      });

      // light spill: quarter size, then sixteenth
      function blur(src, dst, dx, dy, knee) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, dst.w, dst.h);
        draw(pBlur, function () {
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t);
          gl.uniform1i(U.blurTex, 0);
          gl.uniform2f(U.blurDir, dx / dst.w, dy / dst.h);
          gl.uniform1f(U.blurKnee, knee);
        });
      }
      blur(next, glow[1], 1, 0, 0.35); blur(glow[1], glow[0], 0, 1, 0);
      blur(glow[0], glow[3], 1.2, 0, 0); blur(glow[3], glow[2], 0, 1.2, 0);
      gl.viewport(0, 0, W, H);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      draw(pPres, function () {
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, glow[0].t);
        gl.uniform1i(U.presB1, 1);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, glow[2].t);
        gl.uniform1i(U.presB2, 2);
        gl.uniform1f(U.presCss, W / (innerWidth || 1));
        gl.uniform4fv(U.presQ, QUIET);
        gl.uniform1f(U.presQN, QN);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, next.t);
        gl.uniform1i(U.presTex, 0);
        gl.uniform2f(U.presRes, W, H);
        gl.uniform1f(U.presT, t);
        gl.uniform3fv(U.presTint, TINT);
        gl.uniform1f(U.presVel, VEL);
        gl.uniform1f(U.presDeg, DEG.v);
        gl.uniform1f(U.presAcq, ACQ.v);
      });

      tick();
    }

    function tick() { if (!queued && running) { queued = true; requestAnimationFrame(frame); } }
    tick();
    setTimeout(function () { cv.classList.add('lit'); }, 120);
    // shader is live now; make sure the active theme's tint is in effect
    if (window.__reapplyTheme) window.__reapplyTheme();

    /* Frame-budget governor: measure real intervals in one-second windows
       and step the resolution down while the device can't keep up. */
    var gStart = performance.now(), gFrames = 0, gSteps = 0;
    (function govern() {
      gFrames++;
      var el = performance.now() - gStart;
      if (el > 1500) {
        var fps = gFrames / (el / 1000);
        if (el < 4000 && fps < 48 && scale > MIN) { scale = Math.max(MIN, scale * 0.8); stale = true; }
        gStart = performance.now(); gFrames = 0;
        if (++gSteps > 8) return;                  // settled: stop measuring
      }
      requestAnimationFrame(govern);
    })();
  })();


  /* ========================================================
     2. FINDINGS REGISTER
        Projects modelled as findings. Edit this array; the
        markup builds itself.
     ======================================================== */
  var DATA = window.PHOSPHOR || {};
  var FINDINGS = DATA.findings || [];
  var DEMOS = DATA.demos || [];

  var BLOCK = ['\u2591', '\u2592', '\u2593', '\u2588'];

  function linkRow(links, id) {
    var hasCase = !!(id && DATA.cases && DATA.cases[id]);
    if ((!links || !links.length) && !hasCase) return '';
    links = links || [];
    var caseBtn = hasCase
      ? '<button type="button" class="case-go" data-case="' + id + '">case study<i aria-hidden="true">\u25B8</i></button>'
      : '';
    return '<div class="f-links">' + caseBtn + links.map(function (k) {
      return '<a href="' + k.u + '" target="_blank" rel="noopener noreferrer">' +
             k.l + '<i aria-hidden="true">\u2197</i></a>';
    }).join('') + '</div>';
  }

  (function buildFindings() {
    var list = document.getElementById('findings');
    if (!list) return;
    FINDINGS.forEach(function (f, i) {
      var li = document.createElement('li');
      li.innerHTML =
        '<div class="f-row"' + (DATA.cases && DATA.cases[f.id] ? ' data-case="1"' : '') + ' tabindex="0" role="button" aria-expanded="false" aria-controls="b' + i + '">' +
          '<div class="sev" data-s="' + f.s + '" aria-label="severity ' + f.s + ' of 4">' + BLOCK[f.s - 1].repeat(3) + '</div>' +
          '<div class="f-id">' + f.id + '</div>' +
          '<div class="f-title">' + f.title + '</div>' +
          '<div class="f-status" data-st="' + f.status.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '">' + f.status + '</div>' +
        '</div>' +
        '<div class="f-body" id="b' + i + '">' +
          (f.lead ? '<div class="f-lead">' + f.lead + '</div>' : '') +
          '<div>' + f.body + '</div>' +
          '<div class="f-meta">' + f.meta.map(function (m) { return '<span>' + m + '</span>'; }).join('') + '</div>' +
          linkRow(f.links, f.id) +
        '</div>';
      var row = li.querySelector('.f-row'), body = li.querySelector('.f-body');
      function toggle() {
        var open = body.classList.toggle('open');
        row.setAttribute('aria-expanded', String(open));
      }
      row.addEventListener('click', toggle);
      row.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
      });
      list.appendChild(li);
    });
  })();


  (function buildSkills() {
    var host = document.getElementById('skills');
    var sect = document.getElementById('skills-sec');
    var groups = DATA.skills || [];
    if (!host) return;
    if (!groups.length) { if (sect) sect.style.display = 'none'; return; }
    host.innerHTML = groups.map(function (grp) {
      return '<div class="sk-row">' +
        '<div class="sk-g">' + grp.g + '</div>' +
        '<div class="sk-items">' +
          grp.items.map(function (it) { return '<span>' + it + '</span>'; }).join('') +
        '</div></div>';
    }).join('');
  })();

  (function buildTrace() {
    var host = document.getElementById('trace');
    var sect = document.getElementById('trace-sec');
    var rows = DATA.timeline || [];
    var story = DATA.story || [];
    if (!host) return;
    if (!rows.length && !story.length) { if (sect) sect.style.display = 'none'; return; }

    function sesc(t) {
      return String(t).replace(/[&<>"']/g, function (c) {
        return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c];
      });
    }
    function card(c) {
      if (!c) return '';
      if (c.kind === 'sample') {
        // one row per line; key and value in their own columns so a long
        // value wraps under itself instead of back to the left edge
        var lines = String(c.code).split('\n').map(function (ln) {
          if (!ln.trim()) return '<span class="rw rw-gap"></span>';
          if (/^#/.test(ln)) return '<span class="rw cm">' + sesc(ln) + '</span>';
          var m = /^(\S+(?: \S+)?)\s{2,}(.*)$/.exec(ln);
          return m ? '<span class="rw"><span class="kk">' + sesc(m[1]) + '</span><span class="vv">' + sesc(m[2]) + '</span></span>'
                   : '<span class="rw">' + sesc(ln) + '</span>';
        }).join('');
        return '<div class="ev ev-sample"><span class="ev-src">' + sesc(c.src) + '</span>' +
               '<pre class="ev-pre">' + lines + '</pre>' +
               (c.note ? '<span class="ev-after">' + sesc(c.note) + '</span>' : '') + '</div>';
      }
      if (c.kind === 'internal') {
        return '<div class="ev ev-none"><span class="ev-src">internal work \u00b7 no public record</span>' +
               '<span class="ev-after">' + sesc(c.note) + '</span></div>';
      }
      var head = '<span class="ev-bar" aria-hidden="true"><i></i><i></i><i></i>' +
                 '<span class="ev-url">' + sesc(c.addr) + '</span></span>' +
                 '<span class="ev-src">' + sesc(c.src) + '</span>';
      var bodyHtml = c.kind === 'record'
        ? '<dl class="ev-rec">' + c.fields.map(function (f) {
            return '<div><dt>' + sesc(f[0]) + '</dt><dd>' + sesc(f[1]) + '</dd></div>';
          }).join('') + '</dl>'
        : (c.code ? '<pre class="ev-pre ev-src-code">' + String(c.quote).split('\n').map(function (ln) {
              // hanging indent: a wrapped line continues one step in from its own indent
              var n = Math.min(16, (/^ */.exec(ln)[0].length / 4 | 0) * 4);
              return '<span class="ln i' + n + '">' + sesc(ln.replace(/^ +/, '')) + '</span>';
            }).join('') + '</pre>'
                  : '<span class="ev-q">' + sesc(c.quote) + '</span>');
      return '<a class="ev" href="' + sesc(c.url) + '" target="_blank" rel="noopener noreferrer">' +
             head + bodyHtml +
             (c.after ? '<span class="ev-after">' + sesc(c.after) + '</span>' : '') +
             '<span class="ev-go">open source \u2197</span></a>';
    }

    if (story.length) {
      var idx = document.getElementById('st-index');
      if (idx) {
        idx.innerHTML = story.map(function (c, i) {
          return '<li><button type="button" data-ch="' + sesc(c.id) + '">' +
                 '<span class="st-n">' + String(i + 1).padStart(2, '0') + '</span>' +
                 '<span class="st-iy">' + sesc(c.year) + '</span>' +
                 '<span class="st-it">' + sesc(c.title) + '</span></button></li>';
        }).join('');
        idx.addEventListener('click', function (e) {
          var b = e.target.closest('button[data-ch]'); if (!b) return;
          var el = document.getElementById('ch-' + b.getAttribute('data-ch'));
          if (el) el.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' });
        });
      }
      host.classList.add('story');
      host.innerHTML = story.map(function (c) {
        return '<li class="tr-row st-ch" id="ch-' + sesc(c.id) + '" data-state="' + (c.state || 'up') + '">' +
          '<span class="st-y">' + sesc(c.year) + '</span>' +
          '<div class="st-main"><h3 class="st-h">' + sesc(c.title) + '</h3>' +
          '<p class="st-p">' + sesc(c.body) + '</p>' + card(c.card) + '</div></li>';
      }).join('');
      // keep the index in step with the chapter crossing mid-screen
      if (idx && G_OK) {
        var ib = [].slice.call(idx.querySelectorAll('button'));
        [].forEach.call(host.querySelectorAll('.st-ch'), function (li) {
          var id = li.id.replace(/^ch-/, '');
          ST.create({ trigger: li, start: 'top 55%', end: 'bottom 50%', onToggle: function (s) {
            if (s.isActive) ib.forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-ch') === id); });
          } });
        });
      }
    } else host.innerHTML = rows.map(function (r) {
      return '<li class="tr-row" data-state="' + (r.state || 'up') + '">' +
        '<span class="tr-t">' + r.t + '</span>' +
        '<span class="tr-main">' +
          '<span class="tr-what">' + r.what + '</span>' +
          '<span class="tr-where">' + r.where + '</span>' +
          (r.note ? '<span class="tr-note">' + r.note + '</span>' : '') +
        '</span>' +
        '<span class="tr-when">' + r.when + '</span>' +
      '</li>';
    }).join('');

    var items = [].slice.call(host.querySelectorAll('.tr-row'));
    if (!MOTION) {                       // static: the whole trace is already lit
      host.style.setProperty('--fill', '100%');
      items.forEach(function (li) { li.classList.add('lit'); });
      return;
    }
    if (host.classList.contains('story')) host.classList.add('reveal');

    // oscilloscope: the spine is drawn as a live trace - a fine carrier
    // ripple with a pulse at each chapter - and the electron beam writes
    // it as you scroll. Built from the chapters' real positions and
    // rebuilt whenever ScrollTrigger re-measures the page.
    var scope = null;
    if (host.classList.contains('story')) {
      var NS = 'http://www.w3.org/2000/svg';
      var svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'scope-svg'); svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      var track = document.createElementNS(NS, 'path'); track.setAttribute('class', 'sc-track');
      var beam = document.createElementNS(NS, 'path'); beam.setAttribute('class', 'sc-beam');
      svg.appendChild(track); svg.appendChild(beam);
      var head = document.createElement('i'); head.className = 'sc-head';
      host.insertBefore(svg, host.firstChild); host.appendChild(head);
      host.classList.add('scope');
      scope = { p: 0, len: 1 };
      scope.build = function () {
        var H = host.offsetHeight || 1;
        var pulses = items.map(function (li) {
          var dt = parseFloat(getComputedStyle(li, '::before').top) || 0;
          return li.offsetTop + dt + 3.5;
        });
        var d = '';
        for (var y = 0; y <= H; y += 3) {
          var x = 20 + Math.sin(y / 7.5) * 1.6;
          for (var q = 0; q < pulses.length; q++) {
            var u = y - pulses[q];
            if (u > -40 && u < 40) {
              x += -15 * Math.exp(-Math.pow(u / 3.2, 2)) + 9 * Math.exp(-Math.pow((u - 6) / 3.4, 2))
                   - 3 * Math.exp(-Math.pow((u - 16) / 6, 2));
            }
          }
          d += (y ? 'L' : 'M') + x.toFixed(1) + ' ' + y;
        }
        svg.setAttribute('height', H); svg.setAttribute('viewBox', '0 0 40 ' + H);
        svg.style.height = H + 'px';
        track.setAttribute('d', d); beam.setAttribute('d', d);
        scope.len = beam.getTotalLength();
        beam.style.strokeDasharray = scope.len;
        scope.draw();
      };
      scope.draw = function () {
        FIELD.scope = scope.p;
        beam.style.strokeDashoffset = (scope.len * (1 - scope.p)).toFixed(1);
        if (scope.p > 0.001 && scope.p < 0.999) {
          var pt = beam.getPointAtLength(scope.len * scope.p);
          head.style.transform = 'translate(' + (pt.x - 20).toFixed(1) + 'px,' + (pt.y - 5).toFixed(1) + 'px)';
          head.style.opacity = '1';
        } else head.style.opacity = '0';
      };
      if (G_OK) ST.addEventListener('refresh', scope.build);
      scope.build();
    }

    MM.add(BP, function () {
      if (scope) {
        // the beam writes the trace as the chapters pass the 62% line
        gsap.fromTo(scope, { p: 0 }, { p: 1, ease: 'none', onUpdate: scope.draw,
          scrollTrigger: { trigger: host, start: 'top 62%', end: 'bottom 62%', scrub: 0.3 } });
      } else {
        // the beam fills the spine as the trace passes the 62% line
        gsap.fromTo(host, { '--fill': '0%' }, { '--fill': '100%', ease: 'none',
          scrollTrigger: { trigger: host, start: 'top 62%', end: 'bottom 62%', scrub: 0.3 } });
      }

      items.forEach(function (li) {
        // a dot lights once the beam reaches it, and dims again above it
        ST.create({ trigger: li, start: 'top+=24 62%',
          onEnter: function () { li.classList.add('lit'); },
          onLeaveBack: function () { li.classList.remove('lit'); } });

        if (!li.classList.contains('st-ch')) return;
        // a chapter powers on in sequence: year, title, text, then its record
        var yr = li.querySelector('.st-y'), hd = li.querySelector('.st-h'),
            tx = li.querySelector('.st-p'), ev = li.querySelector('.ev');
        var tl = gsap.timeline({ paused: true, defaults: { duration: 0.45, ease: 'expo.out' } });
        if (yr) tl.fromTo(yr, { opacity: 0, scaleY: 0.04, filter: 'brightness(3) blur(1px)' },
                              { opacity: 1, scaleY: 1, filter: 'brightness(1) blur(0px)' }, 0);
        if (hd) tl.fromTo(hd, { opacity: 0, y: 12 }, { opacity: 1, y: 0 }, 0.08);
        if (tx) tl.fromTo(tx, { opacity: 0, y: 12 }, { opacity: 1, y: 0 }, 0.16);
        if (ev) tl.fromTo(ev, { opacity: 0, y: 8, clipPath: 'inset(0% 0% 100% 0%)' },
                              { opacity: 1, y: 0, clipPath: 'inset(0% 0% 0% 0%)', duration: 0.55, ease: 'power3.out' }, 0.24);
        tl.set([yr, ev].filter(Boolean), { clearProps: 'filter,clipPath' });
        ST.create({ trigger: li, start: 'top 70%', once: true,
          onEnter: function () { li.classList.add('in'); tl.play(); } });
      });
    });
  })();

  /* ========================================================
     3. HERO TYPE-ON
     ======================================================== */
  function startTyping() {
    var el = document.getElementById('typed');
    if (!el) return;
    var SEQ = (DATA.hero && DATA.hero.typed) || [];
    if (REDUCE) {
      el.innerHTML = SEQ.map(function (l) {
        return '<div class="' + (l.charAt(0) === '$' ? 'p' : '') + '">' + l + '</div>';
      }).join('');
      return;
    }
    el.innerHTML = '';
    var li = 0;
    (function line() {
      if (li >= SEQ.length) {
        el.insertAdjacentHTML('beforeend', '<span class="caret"></span>');
        return;
      }
      var src = SEQ[li++];
      var d = document.createElement('div');
      if (src.charAt(0) === '$') d.className = 'p';
      el.appendChild(d);
      var ci = 0;
      (function ch() {
        if (ci >= src.length) { setTimeout(line, 260); return; }
        d.textContent += src.charAt(ci++);
        setTimeout(ch, src.charAt(0) === '$' ? 34 : 14);
      })();
    })();
  }


  /* ========================================================
     4. BOOT SEQUENCE — the one orchestrated moment
     ======================================================== */
  (function boot() {
    var el = document.getElementById('boot');
    var skip = document.getElementById('skip');
    if (!el) { startTyping(); return; }

    var LINES = [
      ['DEC VT220 TERMINAL  \u2014  P3 AMBER PHOSPHOR', 'dimline'],
      ['SELF TEST .................. <span class="ok">PASS</span>', ''],
      ['CHARACTER ROM .............. <span class="ok">OK</span>', ''],
      ['SERIAL LINE 9600 8N1 ....... <span class="ok">UP</span>', ''],
      ['', ''],
      ['LOADING OPERATOR PROFILE', 'dimline'],
      ['  handle ....... SUNTERRESAA', ''],
      ['  role ......... security consultant', ''],
      ['  clearance .... authorised engagements only', ''],
      ['', ''],
      ['<span class="ok">READY</span>', '']
    ];

    var done = false;
    function finish() {
      if (done) return;
      done = true;
      if (skip && skip.parentNode) skip.parentNode.removeChild(skip);
      if (MOTION) {
        // power-on: the boot log collapses to a line, the hero opens out of it
        TUNE.boot = 1; TUNE.apply();
        var k = { v: 1 };
        gsap.timeline()
          .to(el, { scaleY: 0.004, filter: 'brightness(4)', duration: 0.24, ease: 'power3.in' })
          .set(el, { display: 'none' })
          .call(function () { FIELD.acquire(); })
          .to(k, { v: 0, duration: 0.85, ease: 'expo.out',
                   onUpdate: function () { TUNE.boot = k.v; TUNE.apply(); },
                   onComplete: function () { if (el.parentNode) el.parentNode.removeChild(el); } }, '+=0.12');
      } else {
        el.classList.add('gone');
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 600);
      }
      startTyping();
    }
    if (skip) skip.addEventListener('click', finish);
    addEventListener('keydown', function (e) { if (e.key === 'Escape') finish(); });
    el.addEventListener('click', finish);

    if (REDUCE) { finish(); return; }

    var i = 0;
    (function next() {
      if (i >= LINES.length) { setTimeout(finish, 420); return; }
      var pair = LINES[i++];
      var d = document.createElement('div');
      if (pair[1]) d.className = pair[1];
      d.innerHTML = pair[0] || '&nbsp;';
      el.appendChild(d);
      setTimeout(next, 90 + Math.random() * 130);
    })();
  })();


  /* ========================================================
     5. CONSOLE
     ======================================================== */
  (function console_() {
    var log = document.getElementById('log');
    var cmd = document.getElementById('cmd');
    if (!log || !cmd) return;

    function say(t, c) {
      var d = document.createElement('div');
      if (c) d.className = c;
      d.innerHTML = t;
      log.appendChild(d);
      log.scrollTop = log.scrollHeight;
    }

    var CMDS = {
      help: function () {
        say('available: <span class="hot">' + Object.keys(CMDS).sort().join('  ') + '</span>');
      },
      findings: function () {
        FINDINGS.forEach(function (f) {
          say(BLOCK[f.s - 1].repeat(3) + '  ' + f.id + '  ' + f.title + '  <span class="hot">' + f.status + '</span>');
        });
      },
      contact: function () {
        say('email, linkedin, github and resume are below.');
        var l = document.querySelector('.links');
        if (l) l.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth' });
      },
      scan: function () {
        say('scanning 10.0.0.0/24 ...');
        var hosts = ['12', '41', '88', '203'], ports = ['22/tcp', '443/tcp', '8080/tcp', '3389/tcp'];
        var n = 0;
        var iv = setInterval(function () {
          if (n >= hosts.length) {
            clearInterval(iv);
            say('4 hosts up. this is a portfolio, not a scanner.', 'hot');
            return;
          }
          say('  10.0.0.' + hosts[n] + '  up  <span class="hot">' + ports[n] + '</span>');
          n++;
        }, 260);
      },
      clear: function () { log.innerHTML = ''; }
    };

    // project-specific commands live in content.js, not here
    var EXTRA = DATA.commands || {};
    Object.keys(EXTRA).forEach(function (k) {
      CMDS[k] = function () { EXTRA[k].forEach(function (line) { say(line); }); };
    });

    say('console ready. type <span class="hot">help</span> for commands.');

    cmd.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var raw = cmd.value.trim().toLowerCase();
      cmd.value = '';
      if (!raw) return;
      var safe = raw.replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
      say('&gt; ' + safe, 'echo');
      if (Object.prototype.hasOwnProperty.call(CMDS, raw)) CMDS[raw]();
      else say(safe + ': not found. try <span class="hot">help</span>.');
    });
  })();



  /* ========================================================
     6. REPLAY PLAYER
        Renders whatever is in PHOSPHOR.demos. Tabs appear
        at two or more. Adding a demo needs no change here.
     ======================================================== */
  (function player() {
    var wrap  = document.getElementById('replay');
    var tabs  = document.getElementById('rp-tabs');
    var head  = document.getElementById('rp-title');
    var blurb = document.getElementById('rp-blurb');
    var bar   = document.getElementById('rp-bar');
    var log   = document.getElementById('rp-log');
    var out   = document.getElementById('rp-out');
    var sum   = document.getElementById('rp-sum');
    var btn   = document.getElementById('rp-run');
    var link  = document.getElementById('rp-link');
    var sect  = document.getElementById('replay-sec');
    if (!wrap || !DEMOS.length) { if (sect) sect.style.display = 'none'; return; }

    var tl = null, stageEls = [], active = -1;

    // one timeline per run: every log line, stage and verdict is placed on it,
    // so a restart or a tab switch kills the whole sequence in one call
    function stop() { if (tl) { tl.kill(); tl = null; } }

    function clearBoard() {
      stop();
      log.innerHTML = ''; out.innerHTML = ''; sum.innerHTML = '';
      stageEls.forEach(function (el) { el.className = 'rp-stage'; });
    }

    function emit(step) {
      if (step.t === 'stage') {
        stageEls.forEach(function (el, i) {
          el.className = 'rp-stage' + (i < step.i ? ' done' : i === step.i ? ' on' : '');
        });
        return;
      }
      if (step.t === 'sum') { sum.innerHTML = step.x; return; }
      if (step.t === 'row') {
        var li = document.createElement('li');
        li.innerHTML =
          '<div class="sev" data-s="' + step.s + '">' + BLOCK[step.s - 1].repeat(3) + '</div>' +
          '<div><span class="rp-name">' + step.n + '</span>' +
          '<span class="rp-why">' + step.w + '</span></div>' +
          '<div class="rp-v" data-v="' + step.k + '">' + step.v + '</div>';
        out.appendChild(li);
        return;
      }
      var d = document.createElement('div');
      d.className = step.t;
      if (step.t === 'gap') d.innerHTML = '&nbsp;';
      else {
        // hanging indent: wrapped lines stay under their own column
        var lead = (step.x.match(/^ */) || [''])[0].length;
        d.textContent = step.x.slice(lead);
        if (lead) { d.style.paddingLeft = lead + 'ch'; }
      }
      log.appendChild(d);
      log.scrollTop = log.scrollHeight;
    }

    function play(instant) {
      var demo = DEMOS[active];
      instant = instant || !G_OK;
      clearBoard();
      btn.disabled = true;
      btn.textContent = instant ? 'replay' : 'running';
      var finish = function () {
        stageEls.forEach(function (el) { el.className = 'rp-stage done'; });
        btn.disabled = false; btn.textContent = 'replay';
      };
      if (instant) { demo.script.forEach(emit); finish(); return; }
      tl = gsap.timeline();
      var at = 0;
      demo.script.forEach(function (step) { at += step.d; tl.call(emit, [step], at / 1000); });
      tl.call(finish, null, (at + 400) / 1000);
    }

    function select(i, autoplay) {
      if (i === active) return;
      active = i;
      var demo = DEMOS[i];

      [].forEach.call(tabs.children, function (t, n) {
        var on = n === i;
        t.className = 'rp-tab' + (on ? ' on' : '');
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
      });

      head.textContent = demo.title;
      blurb.innerHTML = demo.blurb;

      bar.innerHTML = '';
      stageEls = demo.stages.map(function (name) {
        var el = document.createElement('span');
        el.className = 'rp-stage';
        el.textContent = name;
        bar.appendChild(el);
        return el;
      });

      if (demo.link) {
        link.href = demo.link.u;
        link.textContent = demo.link.l + ' \u2197';
        link.hidden = false;
      } else { link.hidden = true; }

      clearBoard();
      btn.textContent = 'run';
      if (autoplay) play(REDUCE);
    }

    if (DEMOS.length > 1) {
      DEMOS.forEach(function (demo, i) {
        var t = document.createElement('button');
        t.type = 'button'; t.className = 'rp-tab';
        t.setAttribute('role', 'tab'); t.textContent = demo.tab;
        t.addEventListener('click', function () { select(i, true); });
        t.addEventListener('keydown', function (e) {
          var n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1;
          if (n < 0 || n >= DEMOS.length) return;
          e.preventDefault(); select(n, false); tabs.children[n].focus();
        });
        tabs.appendChild(t);
      });
    } else { tabs.hidden = true; }

    select(0, false);
    btn.addEventListener('click', function () { play(REDUCE); });

    if (REDUCE || !G_OK) { play(true); return; }
    // runs once, the first time the player is mostly on screen
    ST.create({ trigger: wrap, start: 'top 80%', once: true, onEnter: function () { play(false); } });
  })();


  /* ========================================================
     0b. SCROLL CUE
         (the bloom / beam / tear picker is retired: velocity bloom is the one effect)
     ======================================================== */
  (function presets() {
    [].forEach.call(document.querySelectorAll('.presets a[data-go]'), function (a) {
      a.addEventListener('click', function (e) {
        var el = document.getElementById(a.getAttribute('data-go'));
        if (!el || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        FIELD.degauss();
        el.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' });
        el.setAttribute('tabindex', '-1');
        el.focus({ preventScroll: true });
      });
    });
  })();

  (function scrollCue() {
    var cue = document.getElementById('scrollcue');
    if (!cue) return;
    var gone = false;
    function hide() {
      if (gone) return; gone = true;
      cue.classList.add('gone');
      removeEventListener('scroll', onScroll);
    }
    function onScroll() { if ((window.pageYOffset || 0) > 40) hide(); }
    addEventListener('scroll', onScroll, { passive: true });
    setTimeout(function () { if (!gone) cue.classList.add('idle'); }, 6000);
  })();

  /* ========================================================
     8. DECODE ON SCROLL
        Text resolves out of glyph noise as it enters view -
        the tube redrawing a line, left to right. Only ever
        touches elements whose content is plain text, so no
        markup is destroyed.
     ======================================================== */
  (function decode() {
    if (!MOTION) return;

    var SEL = ['.eyebrow', '.f-title', '.tr-what', '.rp-title', '.sk-g', '.callsign'];
    var GLYPHS = '01<>[]{}/\\|=+*#%$&@?!:;~^ABCDEF0123456789';

    function pick() { return GLYPHS.charAt((Math.random() * GLYPHS.length) | 0); }

    function run(el) {
      var final = el.textContent;
      if (!final.trim()) return;
      var n = final.length;
      // resolve left-to-right: each char locks after its own threshold
      var lock = [];
      for (var i = 0; i < n; i++) lock.push(i * 0.55 + Math.random() * 6);
      var maxLock = Math.max.apply(null, lock) + 3;
      var frame = 0;

      el.setAttribute('aria-label', final);   // screen readers get the real text
      (function step() {
        var out = '';
        for (var i = 0; i < n; i++) {
          var c = final.charAt(i);
          if (c === ' ' || c === '\n') { out += c; continue; }
          out += (frame >= lock[i]) ? c : pick();
        }
        el.textContent = out;
        frame += 1;
        if (frame <= maxLock) requestAnimationFrame(step);
        else el.textContent = final;
      })();
    }

    var targets = [];
    SEL.forEach(function (sel) {
      [].forEach.call(document.querySelectorAll(sel), function (el) {
        // plain-text only: skip anything containing markup
        if (el.children.length === 0 && el.textContent.trim()) targets.push(el);
      });
    });

    // each line redraws once, as its middle crosses the lower edge of the tube
    targets.forEach(function (el) {
      ST.create({ trigger: el, start: 'center 92%', once: true, onEnter: function () { run(el); } });
    });
  })();

  /* ========================================================
     9. SOFTKEYS
        A VT220 function-key row, not a navbar. F1-F6 work as
        real keys; the active key lights with scroll position;
        a hairline tracks total page progress. Also handles
        deep links (#REG-002 opens that finding expanded).
     ======================================================== */
  (function softkeys() {
    var nav  = document.getElementById('softkeys');
    var list = document.getElementById('sk-list');
    var fill = document.getElementById('sk-fill');
    var panel = document.getElementById('sk-panel');
    var glow  = document.getElementById('sk-glow');
    if (!nav || !list) return;

    // digits are the real shortcuts; shown as the key hint so the bar
    // documents itself honestly rather than promising F-keys that
    // browsers reserve.
    var KEYS = [
      { k: '1', id: 'findings-sec', label: 'register' },
      { k: '2', id: 'skills-sec',   label: 'caps'     },
      { k: '3', id: 'trace-sec',    label: 'story'    },
      { k: '4', id: 'recon-sec',    label: 'recon'    },
      { k: '5', id: 'replay-sec',   label: 'replay'   },
      { k: '6', id: 'contact-sec',  label: 'contact'  },
      { k: '7', id: 'hero',         label: 'top'      }
    ].filter(function (x) { return document.getElementById(x.id); });

    function goto(id) {
      var el = document.getElementById(id);
      if (!el) return;
      FIELD.degauss();
      el.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' });
      // move focus for keyboard + screen-reader users without a visible jump
      el.setAttribute('tabindex', '-1');
      el.focus({ preventScroll: true });
    }

    list.innerHTML = KEYS.map(function (x) {
      return '<li><button type="button" data-id="' + x.id + '">' +
             '<b>' + x.k + '</b> <span>' + x.label + '</span></button></li>';
    }).join('');

    [].forEach.call(list.querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () { goto(b.dataset.id); });
    });

    addEventListener('keydown', function (e) {
      // don't steal keys while typing in the console
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.documentElement.classList.contains('case-open')) return;

      // Number keys 1-6 are the real bindings. F5 is reload and F1 is help
      // in most browsers - hijacking those is hostile, so the F-labels are
      // the terminal fiction while the digits do the work.
      var n = parseInt(e.key, 10);
      if (n >= 1 && n <= KEYS.length) { e.preventDefault(); goto(KEYS[n - 1].id); return; }

    });

    /* active key, progress and tuck: one page-length ScrollTrigger drives all three */
    var buttons = [].slice.call(list.querySelectorAll('button'));
    var heroEl = document.getElementById('hero');
    var tucked = null, skIdle = 0;

    // the panel slides down out of the tube and back; first call is instant
    function setTuck(t) {
      if (t === tucked) return;
      var first = tucked === null;
      tucked = t;
      nav.classList.toggle('tuck', t);           // pointer-events only; GSAP moves it
      gsap.to(nav, { y: t ? nav.offsetHeight + 46 : 0, opacity: t ? 0 : 1,
                     duration: first ? 0 : t ? 0.3 : 0.4,
                     ease: t ? 'power3.in' : 'power3.out', overwrite: true });
    }

    function update(s) {
      var vh = innerHeight || 800, best = -1, bestVis = 0;
      KEYS.forEach(function (x, i) {
        var r = document.getElementById(x.id).getBoundingClientRect();
        var vis = Math.max(0, Math.min(vh, r.bottom) - Math.max(0, r.top));
        if (vis > bestVis) { bestVis = vis; best = i; }
      });
      buttons.forEach(function (b, i) {
        b.classList.toggle('on', i === best);
        b.setAttribute('aria-current', i === best ? 'true' : 'false');
      });
      // the lit key spills light onto the surface under the panel
      if (glow) {
        if (best >= 0) {
          var lb = buttons[best];
          glow.style.left  = lb.offsetLeft + 'px';
          glow.style.width = lb.offsetWidth + 'px';
          glow.classList.add('lit');
        } else { glow.classList.remove('lit'); }
      }
      var doc = document.documentElement;
      var max = doc.scrollHeight - vh;
      if (fill) fill.style.width = max > 0 ? ((doc.scrollTop / max) * 100).toFixed(2) + '%' : '0%';

      // hidden while the hero fills the screen; while reading downward it steps
      // aside, and comes back on scroll up, after a pause, or at the end
      if (!MOTION || !heroEl) return;
      var heroDominant = heroEl.getBoundingClientRect().bottom > vh * 0.72;
      var atEnd = doc.scrollTop > max - vh * 0.25;
      clearTimeout(skIdle);
      if (heroDominant) setTuck(true);
      else if (s && s.direction === 1 && !atEnd) {
        setTuck(true);
        skIdle = setTimeout(function () { setTuck(false); }, 900);
      } else if (!s || s.direction === -1 || atEnd) setTuck(false);
    }

    if (G_OK) {
      if (MOTION) gsap.set(nav, { xPercent: -50, x: 0, y: 0 });   // GSAP owns the transform
      ST.create({ start: 0, end: 'max', onUpdate: update });
      ST.addEventListener('refresh', function () { update(); });
    } else {
      addEventListener('scroll', function () { update(); }, { passive: true });
      addEventListener('resize', function () { update(); }, { passive: true });
    }
    update();


    /* The panel sits in the tube as an object. Tilt it toward the cursor
       so it reads as physical rather than as a rectangle with a border.
       Fine pointers only - on touch there is no cursor to track. */
    if (panel && !REDUCE && matchMedia('(pointer: fine)').matches) {
      var raf = false, mx = 0, my = 0;
      addEventListener('mousemove', function (e) {
        mx = e.clientX; my = e.clientY;
        if (raf) return;
        raf = true;
        requestAnimationFrame(function () {
          raf = false;
          var r = panel.getBoundingClientRect();
          var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          // normalise distance, clamp so it never becomes a novelty
          var dx = Math.max(-1, Math.min(1, (mx - cx) / (innerWidth * 0.5)));
          var dy = Math.max(-1, Math.min(1, (my - cy) / (innerHeight * 0.5)));
          panel.style.setProperty('--tiltY', (dx * 5).toFixed(2) + 'deg');
          panel.style.setProperty('--tiltX', (7 - dy * 4).toFixed(2) + 'deg');
        });
      }, { passive: true });
      addEventListener('mouseleave', function () {
        panel.style.setProperty('--tiltY', '0deg');
        panel.style.setProperty('--tiltX', '7deg');
      });
    }

    /* deep links: #REG-002 opens that finding expanded */
    function openHash() {
      var h = (location.hash || '').replace('#', '');
      if (!/^REG-\d+$/i.test(h)) return;
      var rows = document.querySelectorAll('#findings .f-row');
      [].forEach.call(rows, function (row) {
        var idEl = row.querySelector('.f-id');
        if (!idEl || idEl.textContent.trim().toUpperCase() !== h.toUpperCase()) return;
        var body = document.getElementById(row.getAttribute('aria-controls'));
        if (body && !body.classList.contains('open')) {
          body.classList.add('open');
          row.setAttribute('aria-expanded', 'true');
        }
        setTimeout(function () {
          row.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'center' });
        }, 60);
      });
    }
    addEventListener('hashchange', openHash);
    openHash();
  })();

  /* ========================================================
     10. LAMP
         A single moving light source in the tube. Every
         raised surface on the page is lit by this, which is
         what makes the depth read as one physical system
         rather than as unrelated hover effects.
     ======================================================== */
  (function lamp() {
    var el = document.getElementById('lamp');
    if (!el || REDUCE || !matchMedia('(pointer: fine)').matches) return;

    var x = innerWidth * 0.5, y = innerHeight * 0.35;
    var tx = x, ty = y, queued = false;

    addEventListener('mousemove', function (e) {
      tx = e.clientX; ty = e.clientY;
      if (!queued) { queued = true; requestAnimationFrame(step); }
    }, { passive: true });

    function step() {
      queued = false;
      // lag the light behind the cursor so it feels like mass, not a pointer
      x += (tx - x) * 0.12;
      y += (ty - y) * 0.12;
      el.style.transform = 'translate3d(' + (x - 300) + 'px,' + (y - 300) + 'px,0)';
      document.documentElement.style.setProperty('--lampx', x.toFixed(0) + 'px');
      document.documentElement.style.setProperty('--lampy', y.toFixed(0) + 'px');
      if (Math.abs(tx - x) > 0.5 || Math.abs(ty - y) > 0.5) {
        queued = true; requestAnimationFrame(step);
      }
    }
    el.classList.add('on');
    step();
  })();

  /* ========================================================
     11. SCROLL DEPTH + POWER-ON
         Section labels sit slightly further back than their
         content and drift at a different rate; the hero sinks
         and dims as you leave it. On arrival, each section's
         label (number, name and rule) powers on like a tube
         line warming up: a bright soft flash that settles.
         Built per layout and reverted when the layout changes.
     ======================================================== */
  if (MOTION) MM.add(BP, function (ctx) {
    var wide = ctx.conditions.wide;

    // labels drift; on wide screens the section rail is pinned, so only the hero's
    [].forEach.call(document.querySelectorAll('.pane > .eyebrow'), function (el) {
      if (wide && el.parentNode.id !== 'hero') return;
      gsap.fromTo(el, { y: 7 }, { y: -7, ease: 'none',
        scrollTrigger: { trigger: el, start: 'center bottom', end: 'center top', scrub: true } });
    });

    // the hero recedes: drops back and dims, rather than fading
    var heroEl = document.getElementById('hero');
    var callsign = document.querySelector('.callsign');
    var typed = document.getElementById('typed');
    if (heroEl && callsign) {
      var rec = gsap.timeline({ scrollTrigger: { trigger: heroEl, start: 'top top', end: '+=85%', scrub: 0.4 } });
      rec.fromTo(callsign, { y: 0, scale: 1, opacity: 1 }, { y: 46, scale: 0.94, opacity: 0.28, ease: 'none' }, 0);
      if (typed) rec.fromTo(typed, { y: 0, opacity: 1 }, { y: 74, opacity: 0.1, ease: 'none' }, 0);
    }

    // power-on: each channel's heading comes up like a tube warming -
    // a hot horizontal line first, then the picture opens vertically
    [].forEach.call(document.querySelectorAll('section.pane:not(#hero)'), function (sec) {
      var title = sec.querySelector(':scope > .scr-title');
      var plate = sec.querySelector(':scope > .scr-plate');
      if (!title) return;
      gsap.set(title, { opacity: 0 });
      var on = gsap.timeline({ paused: true })
        .fromTo(title, { opacity: 1, scaleY: 0.03, scaleX: 0.7, filter: 'brightness(3.2) blur(1.5px)' },
                       { scaleX: 1, duration: 0.16, ease: 'power2.out' })
        .to(title, { scaleY: 1, filter: 'brightness(1) blur(0px)', duration: 0.42, ease: 'expo.out' })
        .set(title, { clearProps: 'filter,transform' });
      if (plate) on.fromTo(plate, { opacity: 0.2 }, { opacity: 1, duration: 0.05, repeat: 3, yoyo: true, ease: 'none' }, 0)
                   .set(plate, { opacity: 1 });
      ST.create({ trigger: sec, start: 'top 82%', once: true, onEnter: function () { on.play(); } });

      // the signal meter fills as you read through the channel
      var sig = sec.querySelector('.sig');
      if (sig) ST.create({ trigger: sec, start: 'top 75%', end: 'bottom 60%',
        onUpdate: function (s) { sig.style.setProperty('--sig', (Math.round(s.progress * 12) / 12).toFixed(4)); },
        onLeave: function () { sig.style.setProperty('--sig', '1'); },
        onLeaveBack: function () { sig.style.setProperty('--sig', '0'); } });
    });

    // the hero's reticle opens out and fades as the hero recedes
    var cal = document.querySelector('#hero .cal');
    if (cal && heroEl) gsap.fromTo(cal, { scale: 1, opacity: 1 }, { scale: 1.35, opacity: 0, ease: 'none',
      scrollTrigger: { trigger: heroEl, start: 'top top', end: '+=70%', scrub: 0.4 } });
  });

  /* ========================================================
     11b. TUNING
          One scroll handler drives the channel shutter: as a
          section boundary crosses mid-glass the picture closes
          to a hot line and the next channel opens out of it.
          Driven by position, not time, so it is reversible and
          exactly as fast as the visitor's hand. The same
          shutter carries the boot-to-hero power-on (TUNE.boot).
     ======================================================== */
  (function tuning() {
    var sh = document.getElementById('shutter');
    var osd = document.getElementById('osd');
    var osdCh = document.getElementById('osd-ch');
    var osdName = document.getElementById('osd-name');
    var out = document.getElementById('bz-ch');
    var secs = [].slice.call(document.querySelectorAll('#tube > section.pane'));
    if (!sh || !secs.length) return;
    var tops = [], cur = -1, kScroll = 0, osdTl = null;

    function chOf(sec) { var b = sec.querySelector('.scr-ch b'); return b ? b.textContent : 'cal'; }
    function nameOf(sec) { var h = sec.querySelector(':scope > .scr-title'); return h ? h.textContent : 'calibration'; }
    function measure() {
      var y = window.pageYOffset || 0;
      tops = secs.map(function (s) { return s.getBoundingClientRect().top + y; });
    }
    function apply() {
      var k = Math.max(kScroll, TUNE.boot);
      sh.style.setProperty('--k', k.toFixed(4));
    }
    TUNE.apply = apply;

    function showOsd(i) {
      if (!osd) return;
      osdCh.textContent = chOf(secs[i]);
      osdName.textContent = nameOf(secs[i]);
      if (!MOTION) return;
      if (osdTl) osdTl.kill();
      osdTl = gsap.timeline()
        .fromTo(osd, { opacity: 0, filter: 'brightness(2.6) blur(1px)' },
                     { opacity: 1, filter: 'brightness(1) blur(0px)', duration: 0.18, ease: 'power2.out' })
        .to(osd, { opacity: 0, duration: 0.5, ease: 'power1.in' }, '+=1.25');
    }

    function update() {
      var vh = innerHeight || 800, mid = (window.pageYOffset || 0) + vh * 0.5;
      // which channel owns the middle of the glass
      var i = 0;
      for (var n = 0; n < tops.length; n++) if (tops[n] <= mid) i = n;
      if (i !== cur) {
        var first = cur === -1;
        if (!first && MOTION) FIELD.burn(secs[cur].querySelector(':scope > .scr-title, :scope > .callsign'));
        cur = i;
        if (out) out.textContent = chOf(secs[i]);
        if (!first && i > 0) showOsd(i);
        else if (osd && i === 0) gsap.set(osd, { opacity: 0 });
      }
      // (the scroll shutter is retired: the field's beam seam carries channel changes;
      //  the shutter now only performs the boot-to-hero power-on)
    }

    if (G_OK) {
      ST.addEventListener('refresh', function () { measure(); update(); });
      ST.create({ start: 0, end: 'max', onUpdate: update });
    } else {
      addEventListener('scroll', update, { passive: true });
      addEventListener('resize', function () { measure(); update(); }, { passive: true });
    }
    measure(); update();
  })();

  /* ========================================================
     12. PASSIVE RECON
         Reads what any site can read about a visitor, shows
         it to them, and stores none of it. The point is the
         last column: every row says NO. It demonstrates the
         privacy claim instead of asserting it - which is the
         same argument the rest of this site makes about
         evidence.
     ======================================================== */
  (function recon() {
    var list = document.getElementById('rc-list');
    var foot = document.getElementById('rc-foot');
    var sect = document.getElementById('recon-sec');
    if (!list) return;

    function safe(fn, fallback) {
      try { var v = fn(); return (v === undefined || v === null || v === '') ? fallback : v; }
      catch (e) { return fallback; }
    }

    function gpu() {
      try {
        var c = document.createElement('canvas');
        var g = c.getContext('webgl') || c.getContext('experimental-webgl');
        if (!g) return 'unavailable';
        var dbg = g.getExtension('WEBGL_debug_renderer_info');
        if (!dbg) return g.getParameter(g.RENDERER) || 'masked';
        return g.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || 'masked';
      } catch (e) { return 'blocked'; }
    }

    function net() {
      var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (!c) return 'not exposed';
      return [c.effectiveType, c.downlink ? c.downlink + ' Mbps' : null]
        .filter(Boolean).join(' \u00b7 ') || 'not exposed';
    }

    var ROWS = [
      ['screen',      safe(function(){ return screen.width + '\u00d7' + screen.height + ' @ ' + (devicePixelRatio||1) + 'x'; }, 'unknown')],
      ['viewport',    safe(function(){ return innerWidth + '\u00d7' + innerHeight; }, 'unknown')],
      ['timezone',    safe(function(){ return Intl.DateTimeFormat().resolvedOptions().timeZone; }, 'unknown')],
      ['locale',      safe(function(){ return (navigator.languages || [navigator.language]).slice(0,3).join(', '); }, 'unknown')],
      ['platform',    safe(function(){ return (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform; }, 'unknown')],
      ['gpu',         gpu()],
      ['cpu threads', safe(function(){ return navigator.hardwareConcurrency + ' logical'; }, 'not exposed')],
      ['memory',      safe(function(){ return navigator.deviceMemory + ' GB (approx)'; }, 'not exposed')],
      ['touch',       safe(function(){ return (navigator.maxTouchPoints||0) > 0 ? navigator.maxTouchPoints + ' points' : 'none'; }, 'unknown')],
      ['network',     net()],
      ['do not track',safe(function(){ return navigator.doNotTrack === '1' ? 'enabled' : 'not set'; }, 'not set')],
      ['referrer',    safe(function(){ return document.referrer ? new URL(document.referrer).hostname : 'none \u2014 typed or bookmarked'; }, 'none')]
    ];

    list.innerHTML = ROWS.map(function (r) {
      return '<li class="rc-row">' +
               '<span class="rc-k">' + r[0] + '</span>' +
               '<span class="rc-v">' + String(r[1]) + '</span>' +
               '<span class="rc-s">no</span>' +
             '</li>';
    }).join('');

    /* self-audit: measure this page's own footprint, live */
    function audit() {
      var thirdParty = 0, total = 0;
      try {
        var here = location.host;
        var res = performance.getEntriesByType('resource') || [];
        total = res.length;
        res.forEach(function (e) {
          try { if (new URL(e.name).host !== here) thirdParty++; } catch (x) {}
        });
      } catch (e) {}
      var cookies = document.cookie ? document.cookie.split(';').length : 0;
      var stored = 0;
      try { stored = localStorage.length + sessionStorage.length; } catch (e) {}

      if (foot) {
        foot.innerHTML =
          '<b>This page, audited live:</b> ' +
          total + ' request' + (total === 1 ? '' : 's') + ' \u00b7 ' +
          '<span class="' + (thirdParty ? 'bad' : 'ok') + '">' + thirdParty + ' third-party</span> \u00b7 ' +
          '<span class="' + (cookies ? 'bad' : 'ok') + '">' + cookies + ' cookies</span> \u00b7 ' +
          '<span class="' + (stored ? 'bad' : 'ok') + '">' + stored + ' storage entries</span>';
      }
    }
    if (document.readyState === 'complete') audit();
    else addEventListener('load', function () { setTimeout(audit, 300); });
  })();

  /* ========================================================
     14. CASE STUDIES
         A finding row opens into a full case panel. The panel
         grows out of the row it was opened from, holds its own
         tabs (digits switch them), and returns focus and scroll
         to exactly where the reader was.
     ======================================================== */
  (function cases() {
    var CASES = DATA.cases || {};
    var root  = document.getElementById('case');
    var panel = document.getElementById('case-panel');
    var tabs  = document.getElementById('case-tabs');
    var body  = document.getElementById('case-body');
    var foot  = document.getElementById('case-foot');
    if (!root || !panel) return;

    var opener = null, current = null, tabIx = 0, scrollY = 0;

    function esc(t) {
      return String(t).replace(/[&<>"']/g, function (c) {
        return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c];
      });
    }

    var R = {
      overview: function (t) {
        return '<blockquote class="cs-quote">' + esc(t.quote) + '</blockquote>' +
          (t.paras || []).map(function (x) { return '<p class="cs-p">' + x + '</p>'; }).join('') +
          '<dl class="cs-facts">' + (t.facts || []).map(function (f) {
            return '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd></div>';
          }).join('') + '</dl>';
      },
      pipeline: function (t) {
        return '<p class="cs-intro">' + esc(t.intro) + '</p><ol class="cs-pipe">' +
          t.stages.map(function (st, i) {
            return '<li><span class="cs-n">' + String(i + 1).padStart(2, '0') + '</span>' +
                   '<b>' + esc(st[0]) + '</b><span>' + esc(st[1]) + '</span></li>';
          }).join('') + '</ol>' +
          (t.replay ? '<button type="button" class="cs-cta" data-replay="' + (t.replayTab || 0) + '">' + esc(t.replay) + ' \u2192</button>' : '');
      },
      decisions: function (t) {
        return '<p class="cs-intro">' + esc(t.intro) + '</p><ol class="cs-dec">' +
          t.items.map(function (d, i) {
            return '<li><span class="cs-n">' + String(i + 1).padStart(2, '0') + '</span><div>' +
                   '<q>' + esc(d[0]) + '</q><small>' + esc(d[1]) + '</small>' +
                   '<p>' + esc(d[2]) + '</p></div></li>';
          }).join('') + '</ol>';
      },
      matrix: function (t) {
        var head = '<tr><th scope="col">case</th><th scope="col">tier</th>' + t.models.map(function (m) {
          return '<th scope="col"><b>' + esc(m.name) + '</b><small>' + esc(m.shape) + '</small></th>';
        }).join('') + '</tr>';
        var rows = t.rows.map(function (r) {
          if (r.detected) {
            return '<tr class="mx-g"><th scope="row">' + esc(r.label) + '</th><td class="mx-t mx-note">' + esc(r.note) + '</td>' +
              r.detected.map(function (d) { return '<td class="mx-det">' + (d ? 'detected' : 'missed') + '</td>'; }).join('') + '</tr>';
          }
          return r.tiers.map(function (tr, i) {
            return '<tr' + (i === 0 ? ' class="mx-g"' : '') + '>' +
              (i === 0 ? '<th scope="row" rowspan="' + r.tiers.length + '">' + esc(r.label) +
                         (r.flag ? '<em>' + esc(r.flag) + '</em>' : '') + '</th>' : '') +
              '<td class="mx-t">' + esc(tr.tier) + '</td>' +
              tr.cells.map(function (c) {
                var k = c[0], n = c[1], lo = c[2], hi = c[3], pct = Math.round(k / n * 1000) / 10;
                return '<td class="mx-c" data-hot="' + (pct >= 50 ? 2 : pct > 0 ? 1 : 0) + '">' +
                  '<span class="mx-v">' + pct + '%</span><span class="mx-n">' + k + '/' + n + '</span>' +
                  '<span class="mx-bar"><i data-lo="' + lo + '" data-hi="' + hi + '" data-p="' + pct + '"></i></span>' +
                  '<span class="mx-ci">[' + Math.round(lo) + '\u2013' + Math.round(hi) + ']</span></td>';
              }).join('') + '</tr>';
          }).join('');
        }).join('');
        var ctl = '<dl class="mx-ctl"><dt>negative control</dt>' + t.control.map(function (c) {
          return '<dd><b>' + esc(c[0]) + '</b> ' + esc(c[1]) + ' fired <span>FP &lt; ' + esc(c[2]) + '</span></dd>';
        }).join('') + '</dl>';
        return '<p class="cs-intro">' + esc(t.intro) + '</p>' +
          '<div class="mx-wrap"><table class="mx"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table></div>' + ctl;
      },
      screens: function (t) {
        return '<div class="cs-screens-bar"><p class="cs-intro">' + esc(t.intro) + '</p>' +
          '<button type="button" class="cs-tc" aria-pressed="' + tinted + '">tube tint</button></div>' +
          '<div class="browser">' +
            '<div class="br-bar">' +
              '<span class="br-dots" aria-hidden="true"><i></i><i></i><i></i></span>' +
              '<a class="br-url" href="' + esc(t.live) + '" target="_blank" rel="noopener noreferrer" title="Open the live console">' +
                '<span class="br-sch">https://</span>' + esc(t.host) + '<span class="br-path" id="br-path"></span></a>' +
              '<span class="br-live">demo</span>' +
            '</div>' +
            '<div class="br-tabs" role="tablist">' + t.shots.map(function (sh, i) {
              return '<button type="button" class="br-tab" data-shot="' + i + '"><b>' + (i + 1) + '</b>' + esc(sh.title) + '</button>';
            }).join('') + '</div>' +
            '<div class="br-view" id="br-view" title="Click to read full size"></div>' +
          '</div>' +
          '<div class="br-meta"><p class="br-cap" id="br-cap"></p>' +
            '<span class="br-nav"><button type="button" class="br-step" data-step="-1" aria-label="Previous screen">\u2190</button>' +
            '<span id="br-count"></span>' +
            '<button type="button" class="br-step" data-step="1" aria-label="Next screen">\u2192</button></span></div>' +
          '<ol class="cs-notes" id="br-notes"></ol>';
      }
    };

    var tinted = false, shotIx = 0, shotTab = null;

    function showShot(k) {
      if (!shotTab) return;
      var list = shotTab.shots;
      shotIx = (k + list.length) % list.length;
      var sh = list[shotIx];
      var view = document.getElementById('br-view');
      if (!view) return;
      view.classList.remove('swap'); void view.offsetWidth; view.classList.add('swap');
      view.innerHTML =
        '<img src="' + esc(sh.src1) + '" srcset="' + esc(sh.src1) + ' 1280w, ' + esc(sh.src) + ' 2400w" ' +
        'sizes="(max-width: 1160px) 100vw, 1060px" alt="vapt.console ' + esc(sh.title) + ' screen" width="1280" height="658" decoding="async">' +
        sh.spots.map(function (sp, n) {
          return '<button type="button" class="spot" data-s="' + n + '" data-x="' + sp[0] + '" data-y="' + sp[1] + '" aria-label="Note ' + (n + 1) + '">' + (n + 1) + '</button>';
        }).join('');
      [].forEach.call(view.querySelectorAll('.spot'), function (b) {       // CSP: CSSOM, not style=""
        b.style.left = b.getAttribute('data-x') + '%';
        b.style.top  = b.getAttribute('data-y') + '%';
      });
      document.getElementById('br-notes').innerHTML = sh.spots.map(function (sp, n) {
        return '<li data-s="' + n + '"><span>' + (n + 1) + '</span>' + esc(sp[2]) + '</li>';
      }).join('');
      document.getElementById('br-cap').innerHTML = '<b>' + esc(sh.title) + '</b> ' + esc(sh.caption);
      document.getElementById('br-path').textContent = shotIx === 0 ? '' : ' \u00b7 ' + sh.title;
      document.getElementById('br-count').textContent = (shotIx + 1) + ' / ' + list.length;
      [].forEach.call(body.querySelectorAll('.br-tab'), function (b, n) {
        b.classList.toggle('on', n === shotIx);
        b.setAttribute('aria-selected', String(n === shotIx));
      });
      // warm the next screen so switching is instant
      var nx = list[(shotIx + 1) % list.length]; if (nx) { var pre = new Image(); pre.src = nx.src1; }
    }

    var lb = null;
    function openLightbox() {
      if (!shotTab) return;
      var sh = shotTab.shots[shotIx];
      lb = document.createElement('div');
      lb.className = 'lb';
      lb.innerHTML = '<div class="lb-bar"><b>' + esc(sh.title) + '</b> full size \u00b7 scroll to pan' +
                     '<button type="button" class="lb-x" aria-label="Close full size view">esc \u00d7</button></div>' +
                     '<div class="lb-scroll"><img src="' + esc(sh.src) + '" alt="vapt.console ' + esc(sh.title) + ' screen, full size" width="2400" height="1233"></div>';
      var el = lb;
      root.appendChild(el);
      requestAnimationFrame(function () { if (el.parentNode) el.classList.add('in'); });
      var x = lb.querySelector('.lb-x'); if (x) x.focus({ preventScroll: true });
    }
    function closeLightbox() {
      if (!lb) return false;
      var el = lb; lb = null; el.classList.remove('in');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 180);
      return true;
    }

    function showTab(i) {
      if (!current) return;
      var list = current.tabs;
      tabIx = Math.max(0, Math.min(list.length - 1, i));
      [].forEach.call(tabs.children, function (b, n) {
        b.classList.toggle('on', n === tabIx);
        b.setAttribute('aria-selected', String(n === tabIx));
        b.tabIndex = n === tabIx ? 0 : -1;
      });
      var t = list[tabIx];
      body.innerHTML = '<div class="cs-pane cs-' + t.type + '">' + (R[t.type] ? R[t.type](t) : '') + '</div>';
      body.scrollTop = 0;
      // Wilson bands: geometry through the CSSOM (CSP forbids style="")
      [].forEach.call(body.querySelectorAll('.mx-bar i'), function (b) {
        var lo = +b.getAttribute('data-lo'), hi = +b.getAttribute('data-hi'), pv = +b.getAttribute('data-p');
        b.style.left = lo + '%';
        b.style.width = Math.max(hi - lo, 0.6) + '%';
        b.style.setProperty('--pt', (hi > lo ? ((pv - lo) / (hi - lo)) * 100 : 0) + '%');
      });
      shotTab = (t.type === 'screens') ? t : null;
      if (shotTab) showShot(0);
    }

    function open(id, from) {
      var c = CASES[id]; if (!c) return;
      current = c; opener = from || document.activeElement;
      scrollY = window.pageYOffset || 0;

      document.getElementById('case-id').textContent = id;
      document.getElementById('case-kicker').textContent = c.kicker || '';
      document.getElementById('case-title').textContent = c.title;
      tabs.innerHTML = c.tabs.map(function (t, i) {
        return '<button type="button" role="tab" class="case-tab"><b>' + (i + 1) + '</b>' + esc(t.label) + '</button>';
      }).join('');
      [].forEach.call(tabs.children, function (b, i) { b.addEventListener('click', function () { showTab(i); }); });
      foot.innerHTML = (c.links || []).map(function (l) {
        return '<a href="' + esc(l[1]) + '" target="_blank" rel="noopener noreferrer">' + esc(l[0]) + ' \u2197</a>';
      }).join('');

      // grow out of the row it was opened from
      var oy = 50;
      var row = from && from.closest ? (from.closest('li') || from) : null;
      if (row) {
        var r = row.getBoundingClientRect();
        oy = Math.max(0, Math.min(100, ((r.top + r.height / 2) / (innerHeight || 1)) * 100));
      }
      panel.style.setProperty('--oy', oy.toFixed(1) + '%');

      root.hidden = false;
      document.documentElement.classList.add('case-open');
      void panel.offsetWidth;
      root.classList.add('in');
      showTab(0);
      try { history.replaceState(null, '', '#case-' + id); } catch (e) {}
      setTimeout(function () { var x = root.querySelector('.case-x'); if (x) x.focus({ preventScroll: true }); }, 30);
    }

    function close() {
      if (root.hidden) return;
      root.classList.remove('in');
      document.documentElement.classList.remove('case-open');
      setTimeout(function () {
        root.hidden = true; body.innerHTML = ''; current = null; shotTab = null; closeLightbox();
        try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
        try { window.scrollTo(0, scrollY); } catch (e) {}
        if (opener && opener.focus) { try { opener.focus({ preventScroll: true }); } catch (e) {} }
      }, REDUCE ? 0 : 220);
    }

    /* delegated clicks: open, close, replay jump, spots, true colour */
    document.addEventListener('click', function (e) {
      var go = e.target.closest && e.target.closest('.case-go');
      if (go) { e.preventDefault(); e.stopPropagation(); open(go.getAttribute('data-case'), go); return; }
      if (!current) return;
      if (e.target.closest('[data-close]')) { close(); return; }
      if (e.target.closest('[data-replay]')) {
        var rix = +(e.target.closest('[data-replay]').getAttribute('data-replay')) || 0;
        close();
        setTimeout(function () {
          var sec = document.getElementById('replay-sec');
          if (sec) sec.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' });
          var tabsEl = document.querySelectorAll('.rp-tab'); if (tabsEl[rix]) tabsEl[rix].click();
        }, REDUCE ? 20 : 260);
        return;
      }
      var tc = e.target.closest('.cs-tc');
      if (tc) {
        tinted = !tinted;
        root.classList.toggle('tinted', tinted);
        tc.setAttribute('aria-pressed', String(tinted));
        return;
      }
      if (e.target.closest('.lb-x') || (lb && e.target === lb.querySelector('.lb-scroll'))) { closeLightbox(); return; }
      var bt = e.target.closest('.br-tab');
      if (bt) { showShot(+bt.getAttribute('data-shot')); return; }
      var st = e.target.closest('.br-step');
      if (st) { showShot(shotIx + (+st.getAttribute('data-step'))); return; }
      if (e.target.closest('.br-view') && !e.target.closest('.spot')) { openLightbox(); return; }
      var sp = e.target.closest('[data-s]');
      if (sp) {
        var key = sp.getAttribute('data-s');
        [].forEach.call(body.querySelectorAll('[data-s]'), function (n) {
          n.classList.toggle('lit', n.getAttribute('data-s') === key);
        });
      }
    }, true);

    /* keys: esc closes, digits and arrows switch tabs, tab stays inside */
    document.addEventListener('keydown', function (e) {
      if (!current) return;
      if (e.key === 'Escape') { e.preventDefault(); if (!closeLightbox()) close(); return; }
      if (lb) return;
      if (shotTab && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') &&
          !(e.target && e.target.classList && e.target.classList.contains('case-tab'))) {
        e.preventDefault(); showShot(shotIx + (e.key === 'ArrowRight' ? 1 : -1)); return;
      }
      var n = parseInt(e.key, 10);
      if (n >= 1 && n <= current.tabs.length && !(e.target && e.target.tagName === 'INPUT')) {
        e.preventDefault(); showTab(n - 1); return;
      }
      if (e.key === 'ArrowRight' && e.target && e.target.classList.contains('case-tab')) { showTab(tabIx + 1); tabs.children[tabIx].focus(); }
      if (e.key === 'ArrowLeft'  && e.target && e.target.classList.contains('case-tab')) { showTab(tabIx - 1); tabs.children[tabIx].focus(); }
      if (e.key === 'Tab') {
        var f = [].slice.call(panel.querySelectorAll('button, a[href], [tabindex="0"]'))
                  .filter(function (x) { return x.offsetParent !== null; });
        if (!f.length) return;
        var a = f[0], z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    }, true);

    /* deep link: #case-REG-001 */
    function fromHash() {
      var m = /^#case-(REG-\d+)$/i.exec(location.hash || '');
      if (m && CASES[m[1].toUpperCase()]) {
        var btn = document.querySelector('.case-go[data-case="' + m[1].toUpperCase() + '"]');
        open(m[1].toUpperCase(), btn);
      }
    }
    addEventListener('hashchange', fromHash);
    setTimeout(fromHash, 60);
    window.__openCase = open;
  })();

  /* ========================================================
     7. UPTIME
     ======================================================== */
  (function uptime() {
    var el = document.getElementById('up');
    if (!el) return;
    var t0 = Date.now();
    setInterval(function () {
      var s = Math.floor((Date.now() - t0) / 1000);
      el.textContent = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
        .map(function (n) { return String(n).length < 2 ? '0' + n : String(n); }).join(':');
    }, 1000);
  })();

  /* ========================================================
     13. REFRESH
         Trigger positions are measured once; re-measure when
         fonts, images or expanding content change the layout.
     ======================================================== */
  if (G_OK) {
    var rt = 0;
    var soon = function () { clearTimeout(rt); rt = setTimeout(function () { ST.refresh(); }, 150); };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon);
    addEventListener('load', soon);
    var tube = document.getElementById('tube');
    if (tube && 'ResizeObserver' in window) new ResizeObserver(soon).observe(tube);
  }

})();
