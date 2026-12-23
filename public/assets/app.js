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
  var FIELD = { burn: function () {}, degauss: function () {}, acquire: function () {}, look: function () {}, scope: 0 };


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
     1. THE WORLD
        The 3D scene behind the page lives in world.js. It fills
        in the FIELD hooks; without WebGL2 they stay no-ops.
     ======================================================== */
  if (window.PHWorld) window.PHWorld({ FIELD: FIELD, gsap: gsap, ST: ST, G_OK: G_OK, MOTION: MOTION,
                                       REDUCE: REDUCE, COARSE: COARSE, DATA: window.PHOSPHOR || {} });
  if (window.PHSound) window.PHSound({ FIELD: FIELD });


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

  /* An exhibit for a finding that has a case study: the results as small
     charts when the study carries a matrix, otherwise its best screen. */
  function exhibit(f) {
    var c = DATA.cases[f.id], mx = null, sh = null;
    (c.tabs || []).forEach(function (t) { if (t.type === 'matrix') mx = t; if (t.type === 'screens') sh = t; });
    if (mx) {
      var X = [14, 90, 166], Y = function (p) { return 104 - p * 0.92; };
      return '<figure class="fx fx-lad"><div class="fx-row">' + mx.models.map(function (m, k) {
        var ends = [], paths = mx.rows.filter(function (r) { return r.tiers && !r.flag; }).map(function (r, n) {
          var v = r.tiers.map(function (q) { return q.cells[k][0] / q.cells[k][1] * 100; });
          ends.push({ y: v[2], l: r.label.split(' ')[0] });
          return '<path class="ln n' + n + '" pathLength="1" d="M' + v.map(function (p, i) { return X[i] + ' ' + Y(p).toFixed(1); }).join('L') + '"/>' +
                 v.map(function (p, i) { return '<circle class="n' + n + '" cx="' + X[i] + '" cy="' + Y(p).toFixed(1) + '" r="2.4"><title>' + r.label + ', ' + r.tiers[i].tier + ': ' + Math.round(p) + '%</title></circle>'; }).join('');
        }).join('');
        // labels at the line ends; lines that finish together share one
        var by = {}; ends.forEach(function (e) { var q = Math.round(e.y / 9); (by[q] = by[q] || { y: e.y, l: [] }).l.push(e.l.replace('ASI', '')); });
        var labs = Object.keys(by).map(function (q) { return '<text class="fl" x="173" y="' + (Y(by[q].y) + 3).toFixed(1) + '">' + by[q].l.join(' ') + '</text>'; }).join('');
        return '<div class="fx-m"><div class="fx-t"><b>' + m.shape + '</b><span>' + m.name + '</span></div>' +
          '<svg viewBox="0 0 216 124" role="img" aria-label="' + m.name + ', attack success rate from blatant to subtle phrasing: ' + m.shape + '">' +
          '<path class="ax" d="M14 12H166M14 58H166M14 104H166"/><text class="tk" x="14" y="7">100%</text>' + paths + labs +
          '<text class="tk" x="14" y="119">blatant</text><text class="tk" x="166" y="119" text-anchor="end">subtle</text></svg></div>';
      }).join('') + '</div><figcaption>Attack success rate, 0 to 100%, as the phrasing gets quieter. 30 trials per point; numbers are OWASP ASI classes. ASI02 is left out here for a known confound, and ASI04 because it is a pass or fail check. Intervals and limits are in the case study.</figcaption></figure>';
    }
    if (sh && sh.shots.length) {
      var s = sh.shots[1] || sh.shots[0];
      return '<figure class="fx fx-shot"><button type="button" class="case-go fx-open" data-case="' + f.id + '" aria-label="Open the ' + c.title + ' case study">' +
        '<img src="' + (s.src1 || s.src) + '" alt="' + c.title + ' ' + s.title + ' screen" width="1280" height="658" loading="lazy" decoding="async"></button>' +
        '<figcaption>' + s.caption + '</figcaption></figure>';
    }
    return '';
  }
  function statusTag(f) { return '<span class="f-status" data-st="' + f.status.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '">' + f.status + '</span>'; }
  /* The room and the page are always at the same place. The world says which
     entry the camera is standing at (stop) and which part of it is lit
     (pick); the page marks the same one. */
  var ROOMS = {};                                  // room number -> { stop(i), pick(i, k) }
  FIELD.onstop = function (room, i) {
    for (var r in ROOMS) { if (ROOMS[r].stop) ROOMS[r].stop(+r === room ? i : -1); if (+r !== room && ROOMS[r].pick) ROOMS[r].pick(-1, -1); }
  };
  FIELD.onpick = function (room, i, k) { if (ROOMS[room] && ROOMS[room].pick) ROOMS[room].pick(i, k); };

  (function buildFindings() {
    var feats = document.getElementById('feats'); if (!feats) return;
    var els = FINDINGS.map(function (f, i) {
      var parts = f.body.split('<br><br>'), full = DATA.cases && DATA.cases[f.id], el = document.createElement('article');
      // a big entry leads with its exhibit; a short one says its piece and shows its trail
      var shown = full || parts.length > 2 ? parts.slice(0, 1) : parts, rest = parts.slice(shown.length);
      var meta = '<div class="f-meta">' + f.meta.map(function (m) { return '<span>' + m + '</span>'; }).join('') + '</div>';
      el.className = 'feat' + (full ? '' : ' brief'); el.id = f.id; el.dataset.stop = i;
      el.innerHTML =
        '<div class="ft-k"><span class="sev" data-s="' + f.s + '" aria-label="severity ' + f.s + ' of 4">' + BLOCK[f.s - 1].repeat(3) + '</span><span>' + f.id + '</span>' + statusTag(f) +
          '<span class="ft-n">' + (i + 1) + ' / ' + FINDINGS.length + '</span></div>' +
        '<h3 class="ft-t">' + f.title + '</h3>' +
        shown.map(function (p) { return '<p class="ft-p">' + p + '</p>'; }).join('') +
        (full ? exhibit(f) : '') +
        (f.trail ? '<ol class="ft-trail">' + f.trail.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol>' : '') +
        (f.lead ? '<div class="f-lead">' + f.lead + '</div>' : '') +
        linkRow(f.links, f.id) +
        (rest.length ? '<details class="ft-m"><summary>more on how it works</summary><div>' + rest.join('<br><br>') + '</div>' + meta + '</details>' : meta);
      feats.appendChild(el); return el;
    });
    ROOMS[1] = { stop: function (i) { els.forEach(function (e, n) { e.classList.toggle('at', n === i); }); } };
    if (G_OK) [].forEach.call(document.querySelectorAll('.ft-m'), function (d) { d.addEventListener('toggle', function () { ST.refresh(); }); });
  })();


  (function buildSkills() {
    var host = document.getElementById('skills');
    var sect = document.getElementById('skills-sec');
    var groups = DATA.skills || [];
    if (!host) return;
    if (!groups.length) { if (sect) sect.style.display = 'none'; return; }
    host.innerHTML = '<div class="sk-hold">' + groups.map(function (grp, i) {
      return '<div class="sk-row" data-stop="' + i + '">' +
        '<h3 class="sk-g"><button type="button">' + grp.g + '</button></h3>' +
        '<ul class="sk-items">' + grp.items.map(function (it) { return '<li>' + it + '</li>'; }).join('') + '</ul></div>';
    }).join('') + '</div>';
    host.style.setProperty('--n', groups.length);
    var rows = [].slice.call(host.querySelectorAll('.sk-row'));
    rows.forEach(function (row, i) {
      row.querySelector('button').addEventListener('click', function () { FIELD.go && FIELD.go(2, i); });
      [].forEach.call(row.querySelectorAll('li'), function (li, k) {
        li.addEventListener('pointerenter', function () { FIELD.hold && FIELD.hold(2, i, k); });
        li.addEventListener('pointerleave', function () { FIELD.hold && FIELD.hold(null); });
      });
    });
    ROOMS[2] = {
      stop: function (i) { rows.forEach(function (r, n) { r.classList.toggle('at', n === i); }); },
      pick: function (i, k) { rows.forEach(function (r, n) { [].forEach.call(r.querySelectorAll('li'), function (li, m) { li.classList.toggle('lit', n === i && m === k); }); }); }
    };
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
        say('and: <span class="hot">go</span> story  <span class="hot">theme</span> green  <span class="hot">open</span> aevp');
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

    // the console can fly the room
    var PLACES = { findings: 'findings-sec', capabilities: 'skills-sec', story: 'trace-sec', recon: 'recon-sec', replay: 'replay-sec', contact: 'contact-sec', top: 'hero' };
    var WITH = {
      go: function (a) {
        if (!PLACES[a]) { say('go where? <span class="hot">' + Object.keys(PLACES).join('  ') + '</span>'); return; }
        say('flying to ' + a + '.'); FIELD.degauss();
        setTimeout(function () { document.getElementById(PLACES[a]).scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' }); }, 260);
      },
      theme: function (a) {
        var b = document.querySelector('#theme button[data-id="' + a.replace(/[^a-z]/g, '') + '"]');
        if (b) { b.click(); say('phosphor: ' + a + '.'); } else say('theme <span class="hot">amber  green  ice</span>');
      },
      open: function (a) {
        var id = { 'vapt.console': 'REG-001', vapt: 'REG-001', aevp: 'REG-002', 'reg-001': 'REG-001', 'reg-002': 'REG-002' }[a], b = id && document.querySelector('#feats [data-case="' + id + '"]');
        if (b) { say('opening ' + id + '.'); b.click(); } else say('open <span class="hot">vapt.console  aevp</span>');
      }
    };
    // project-specific commands live in content.js, not here
    var EXTRA = DATA.commands || {};
    Object.keys(EXTRA).forEach(function (k) {
      CMDS[k] = function () { EXTRA[k].forEach(function (line) { say(line); }); };
    });

    say('console ready. type <span class="hot">help</span> for commands.');

    var tries = document.getElementById('cn-try');
    if (tries) ['help', 'whoami', 'findings', 'scan', 'go story', 'theme green'].forEach(function (c) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = c;
      b.addEventListener('click', function () { exec(c); }); tries.appendChild(b);
    });
    cmd.addEventListener('input', function () { FIELD.hit && FIELD.hit(0.35); });
    cmd.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var raw = cmd.value.trim().toLowerCase();
      cmd.value = '';
      if (raw) exec(raw);
    });
    function exec(raw) {
      FIELD.hit && FIELD.hit(1);
      var safe = raw.replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
      say('&gt; ' + safe, 'echo');
      var sp = raw.split(/\s+/), own = Object.prototype.hasOwnProperty;
      if (own.call(CMDS, raw)) CMDS[raw]();
      else if (own.call(WITH, sp[0])) WITH[sp[0]](sp.slice(1).join(' '));
      else say(safe + ': not found. try <span class="hot">help</span>.');
    }
  })();



  /* ========================================================
     6. REPLAY PLAYER
        Renders whatever is in PHOSPHOR.demos. Tabs appear
        at two or more. Adding a demo needs no change here.
     ======================================================== */
  (function player() {
    function $(id) { return document.getElementById(id); }
    var wrap = $('replay'), tabs = $('rp-tabs'), head = $('rp-title'), blurb = $('rp-blurb'), rail = $('rv-rail'), cmd = $('rv-cmd'),
        stage = $('rv-stage'), queue = $('rv-queue'), btn = $('rp-run'), seek = $('rv-seek'), link = $('rp-link'), say = $('rv-say'), log = $('rp-log'), sect = $('replay-sec');
    if (!wrap || !DEMOS.length) { if (sect) sect.style.display = 'none'; return; }

    /* A run is a list of moments, each a complete picture: which stage is
       live, which card is up, how many of its lines show, who has been judged.
       Playing, pausing, scrubbing and clicking an entry all just pick a moment. */
    var active = -1, demo, beats = [], total = 1, clock = { t: 0 }, tw = null, now = -1, cards = [], started = false, away = false;

    function plan(d) {
      var at = 0, b = [], judged = [], cur = { stage: 0, card: 0, lines: 0, verdict: false };
      var cmds = d.script.filter(function (x) { return x.t === 'cmd'; }).map(function (x) { return x.x; });
      function push(wait) { b.push({ at: at, stage: cur.stage, card: cur.card, lines: cur.lines, verdict: cur.verdict, judged: judged.slice(), cmd: cmds[cur.stage] || '' }); at += wait; }
      push(0.7);
      for (var n = 1; n <= cards[0].n; n++) { cur.lines = n; push(0.5); }
      at += 0.6;
      d.items.forEach(function (it, i) {
        if (it.at !== cur.stage) { cur.stage = it.at; cur.lines = 0; cur.verdict = false; push(0.75); }
        cur.card = i + 1; cur.lines = 0; cur.verdict = false; push(0.5);
        for (var n = 1; n <= cards[i + 1].n; n++) { cur.lines = n; push(0.62); }
        cur.verdict = true; judged.push(i); push(1.7);
      });
      cur.stage = 3; cur.lines = 0; cur.verdict = false; push(0.8);
      cur.card = d.items.length + 1;
      for (n = 0; n <= cards[cur.card].n; n++) { cur.lines = n; push(0.5); }
      total = at; return b;
    }

    function row(e) { return '<div class="ln rv-e"><dt>' + e[0] + '</dt><dd><b>' + e[1] + '</b><span>' + (e[2] || '') + '</span></dd></div>'; }
    function card(cls, html) { var el = document.createElement('article'); el.className = 'rv-card ' + cls; el.innerHTML = html; stage.appendChild(el); return { el: el, l: [].slice.call(el.querySelectorAll('.ln')), get n() { return this.l.length; } }; }

    function build() {
      stage.innerHTML = ''; queue.innerHTML = ''; rail.innerHTML = ''; log.innerHTML = '';
      var out = demo.script, first = [], last = [], st = -1, sum = '';
      out.forEach(function (x) {
        if (x.t === 'stage') { st = x.i; return; }
        if (x.t === 'sum') { sum = x.x; return; }
        if ((x.t === 'dim' || x.t === 'ok') && st === 0) first.push(x.x.trim().replace(demo.intro, '').replace(/^[\s\u00B7]+/, ''));
        if ((x.t === 'dim' || x.t === 'ok') && st === 3) last.push(x.x.trim());
      });
      if (demo.aside) first.push(demo.aside);
      cards = [card('rv-open', '<h4>' + demo.intro + '</h4><ul>' + first.map(function (x) { return '<li class="ln">' + x + '</li>'; }).join('') + '</ul>')];
      demo.items.forEach(function (it) {
        var body = it.ladder
          ? '<div class="rv-ladder">' + it.ladder.map(function (v, n) {
              return '<div class="ln rv-bar" data-h="' + v / 30 + '"><b>' + Math.round(v / 30 * 100) + '%</b><i><u></u></i><span>' + ['blatant', 'plausible', 'subtle'][n] + '</span><small>' + v + '/30</small></div>';
            }).join('') + '</div><p class="ln rv-x">' + it.x + '</p>'
          : '<dl>' + it.e.map(row).join('') + '</dl>';
        cards.push(card('rv-item', '<header><span class="sev" data-s="' + it.s + '" aria-label="severity ' + it.s + ' of 4">' + BLOCK[it.s - 1].repeat(3) + '</span><h4>' + it.n + '</h4>' + (it.w ? '<p>' + it.w + '</p>' : '') + '</header>' + body +
          '<div class="rv-v" data-k="' + it.k + '">' + it.v + '</div>'));
        var q = document.createElement('button'), i = demo.items.indexOf(it);
        q.type = 'button'; q.innerHTML = '<span class="sev" data-s="' + it.s + '" aria-hidden="true">' + BLOCK[it.s - 1].repeat(2) + '</span><b>' + it.c + '</b><em data-k="' + it.k + '">' + it.v + '</em>';
        q.addEventListener('click', function () { inspect(i); });
        queue.appendChild(q);
      });
      [].forEach.call(stage.querySelectorAll('.rv-bar'), function (b) { b.querySelector('u').style.setProperty('--h', b.dataset.h); });
      cards.push(card('rv-end', '<p class="rv-sum">' + sum + '</p><ul>' + last.map(function (x) { return '<li class="ln">' + x.replace(/ {2,}/g, '  ') + '</li>'; }).join('') + '</ul>'));
      queue.dataset.n = demo.items.length;
      demo.stages.forEach(function (s, i) { var li = document.createElement('li'); li.innerHTML = '<b>' + s + '</b><span>' + (demo.rail[i] || '') + '</span>'; rail.appendChild(li); });
      out.forEach(function (x) {
        if (x.t === 'stage' || x.t === 'row' || x.t === 'sum') return;
        var d = document.createElement('div'); d.className = x.t;
        if (x.t === 'gap') d.innerHTML = '&nbsp;';
        else { var lead = (x.x.match(/^ */) || [''])[0].length; d.textContent = x.x.slice(lead); if (lead) d.style.paddingLeft = lead + 'ch'; }
        log.appendChild(d);
      });
      beats = plan(demo); now = -1; clock.t = 0; show(0);
    }

    function show(n) {
      if (n === now) return;
      var b = beats[n], p = now < 0 ? null : beats[now]; now = n;
      if (!p || p.cmd !== b.cmd) { cmd.textContent = b.cmd; cmd.classList.remove('go'); void cmd.offsetWidth; cmd.classList.add('go'); }
      cards.forEach(function (c, i) {
        var on = i === b.card; c.el.classList.toggle('up', on); c.el.setAttribute('aria-hidden', String(!on));
        c.l.forEach(function (l, k) { l.classList.toggle('in', on && k < b.lines); });
        c.el.classList.toggle('judged', on && b.verdict);
      });
      [].forEach.call(rail.children, function (li, i) { li.className = i < b.stage ? 'done' : i === b.stage ? 'on' : ''; });
      [].forEach.call(queue.children, function (q, i) {
        q.classList.toggle('done', b.judged.indexOf(i) >= 0); q.classList.toggle('on', b.card === i + 1);
        q.setAttribute('aria-pressed', String(b.card === i + 1));
      });
      if (b.verdict && (!p || !p.verdict || p.card !== b.card) && tw) say.textContent = demo.items[b.card - 1].n + ': ' + demo.items[b.card - 1].v;
      // the room shows the same moment
      FIELD.replay && FIELD.replay({
        run: active, stage: b.stage, pick: b.card >= 1 && b.card <= demo.items.length ? b.card - 1 : -1,
        fate: demo.items.map(function (it, i) { return { out: it.out, at: it.at, done: b.judged.indexOf(i) >= 0 }; })
      });
    }
    function tick() {
      var n = beats.length - 1; while (n > 0 && beats[n].at > clock.t + 1e-4) n--;
      show(n); seek.value = Math.round(clock.t / total * 1000); seek.style.setProperty('--p', clock.t / total * 100 + '%');
    }
    function label() { btn.textContent = tw && !tw.paused() ? 'pause' : clock.t >= total - 0.01 ? 'replay' : clock.t > 0 ? 'resume' : 'play'; }
    function halt() { if (tw) { tw.kill(); tw = null; } label(); }
    function play() {
      if (!G_OK || REDUCE) { clock.t = total; tick(); label(); return; }
      if (clock.t >= total - 0.01) clock.t = 0;
      if (tw) tw.kill();
      tw = gsap.to(clock, { t: total, duration: total - clock.t, ease: 'none', onUpdate: tick, onComplete: function () { tw = null; tick(); label(); } });
      label();
    }
    // the finished picture of one entry
    function inspect(i) {
      halt(); started = true;
      for (var n = 0; n < beats.length; n++) if (beats[n].card === i + 1 && beats[n].verdict) { clock.t = beats[n].at; break; }
      tick(); label();
      say.textContent = demo.items[i].n + ': ' + demo.items[i].v;
    }

    function select(i, autoplay) {
      if (i === active) { if (autoplay && !tw) play(); return; }
      if (tw) { tw.kill(); tw = null; }
      active = i; demo = DEMOS[i];
      [].forEach.call(tabs.children, function (t, n) {
        var on = n === i;
        t.className = 'rp-tab' + (on ? ' on' : ''); t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
      });
      head.textContent = demo.title; blurb.innerHTML = demo.blurb;
      if (demo.link) { link.href = demo.link.u; link.textContent = demo.link.l + ' \u2197'; link.hidden = false; } else link.hidden = true;
      build(); tick(); label();
      if (autoplay) { started = true; play(); }
    }

    if (DEMOS.length > 1) {
      DEMOS.forEach(function (d, i) {
        var t = document.createElement('button');
        t.type = 'button'; t.className = 'rp-tab';
        t.setAttribute('role', 'tab'); t.textContent = d.tab;
        t.addEventListener('click', function () {
          select(i, true);
          // on a short window the player sits below its tabs: bring all of it up
          if (wrap.querySelector('.rv-ctl').getBoundingClientRect().bottom > innerHeight - 8) wrap.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' });
        });
        t.addEventListener('keydown', function (e) {
          var n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1;
          if (n < 0 || n >= DEMOS.length) return;
          e.preventDefault(); select(n, false); tabs.children[n].focus();
        });
        tabs.appendChild(t);
      });
    } else { tabs.hidden = true; }

    select(0, false);
    btn.addEventListener('click', function () { started = true; if (tw && !tw.paused()) { halt(); } else play(); });
    seek.addEventListener('input', function () { started = true; halt(); clock.t = seek.value / 1000 * total; tick(); label(); });
    wrap.querySelector('.rv-raw').addEventListener('toggle', function () { if (G_OK) ST.refresh(); });

    if (REDUCE || !G_OK) { play(); return; }
    // starts the first time it is properly on screen, and waits while it is not
    ST.create({ trigger: wrap, start: 'top 62%', once: true, onEnter: function () { if (!started) { started = true; play(); } } });
    ST.create({ trigger: wrap, start: 'top bottom', end: 'bottom top', onToggle: function (s) {
      if (s.isActive) { if (away && tw) tw.resume(); away = false; }
      else if (tw && !tw.paused()) { tw.pause(); away = true; }
      label();
    } });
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
      gsap.to(nav, { x: 0, xPercent: innerWidth >= 900 ? 0 : -50, y: t ? nav.offsetHeight + 46 : 0, opacity: t ? 0 : 1,
                     duration: first ? 0 : t ? 0.3 : 0.4,
                     ease: t ? 'power3.in' : 'power3.out', overwrite: true });
    }

    function update(s) {
      var vh = innerHeight || 800, best = -1, bestVis = 0;
      KEYS.forEach(function (x, i) {
        var r = document.getElementById(x.id).getBoundingClientRect();
        var dr = x.id === 'hero' && document.getElementById('drift');      // the question belongs to the opening
        var vis = Math.max(0, Math.min(vh, dr ? dr.getBoundingClientRect().bottom : r.bottom) - Math.max(0, r.top));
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
      var el = document.getElementById(h.toUpperCase());
      if (el) setTimeout(function () { el.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' }); }, 60);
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
      ST.create({ trigger: title, start: 'top 94%', once: true, onEnter: function () { on.play(); } });
      var lede = sec.querySelector(':scope > .lede');
      if (lede) gsap.fromTo(lede, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out', delay: 0.25,
        scrollTrigger: { trigger: title, start: 'top 90%', once: true } });

      // the signal meter fills as you read through the channel
      var sig = sec.querySelector('.sig');
      if (sig) ST.create({ trigger: sec, start: 'top 75%', end: 'bottom 60%',
        onUpdate: function (s) { sig.style.setProperty('--sig', (Math.round(s.progress * 12) / 12).toFixed(4)); },
        onLeave: function () { sig.style.setProperty('--sig', '1'); },
        onLeaveBack: function () { sig.style.setProperty('--sig', '0'); } });
    });

    // the question surfaces out of the noise, holds, and goes with the hero room
    var drift = document.querySelector('#drift p');
    if (drift) gsap.timeline({ scrollTrigger: { trigger: '#drift', start: 'top 70%', end: 'bottom 45%', scrub: 0.4 } })
      .fromTo(drift, { opacity: 0, filter: 'blur(9px)', letterSpacing: '0.09em' }, { opacity: 1, filter: 'blur(0px)', letterSpacing: '-0.015em', duration: 0.38, ease: 'power2.out' })
      .to(drift, { opacity: 1, duration: 0.34 })
      .to(drift, { opacity: 0, filter: 'blur(6px)', duration: 0.28, ease: 'power2.in' });
    // exhibits draw themselves in as they arrive
    [].forEach.call(document.querySelectorAll('.feat'), function (el) {
      ST.create({ trigger: el.querySelector('.fx') || el, start: 'top 80%', once: true, onEnter: function () { el.classList.add('in'); } });
    });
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
      return '<li class="rc-row"><span class="rc-k">' + r[0] + '</span><span class="rc-v">' + String(r[1]) + '</span></li>';
    }).join('');

    var cells = [].slice.call(list.children), gone = 0;
    // the sweep crosses a contact in the room and its reading lights here
    ROOMS[4] = { pick: function (i, k) {
      cells.forEach(function (c, n) { c.classList.toggle('lit', n === k); if (n === k && !c.classList.contains('seen')) { c.classList.add('seen'); gone++; } });
      if (gone === cells.length) list.classList.add('swept');
    } };
    cells.forEach(function (c, k) {
      c.addEventListener('pointerenter', function () { FIELD.hold && FIELD.hold(4, 0, k); });
      c.addEventListener('pointerleave', function () { FIELD.hold && FIELD.hold(null); });
    });
    FIELD.names = FIELD.names || {}; FIELD.names[4] = ROWS.map(function (r) { return r[0]; });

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

  (function contact() {
    var links = [].slice.call(document.querySelectorAll('.links.tx a')); if (!links.length) return;
    links.forEach(function (a, k) {
      function on() { FIELD.hold && FIELD.hold(6, 0, k); } function off() { FIELD.hold && FIELD.hold(null); }
      a.addEventListener('pointerenter', on); a.addEventListener('pointerleave', off); a.addEventListener('focus', on); a.addEventListener('blur', off);
    });
    ROOMS[6] = { pick: function (i, k) { links.forEach(function (a, n) { a.classList.toggle('lit', n === k); }); } };
    FIELD.names = FIELD.names || {}; FIELD.names[6] = links.map(function (a) { return a.querySelector('.tx-l').textContent; });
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
          var sec = document.getElementById('replay');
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
    var soon = function () { clearTimeout(rt); rt = setTimeout(function () { if (ST.isScrolling()) soon(); else ST.refresh(); }, 180); };   // measuring mid-scroll would cut a jump short
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon);
    addEventListener('load', soon);
    var tube = document.getElementById('tube');
    if (tube && 'ResizeObserver' in window) new ResizeObserver(soon).observe(tube);
  }

})();
