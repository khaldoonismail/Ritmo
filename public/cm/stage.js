/* Ritmo: curriculum and year picker, shared by Class Mode (public/class-mode.html)
   and Little Ritmo (public/little-ritmo.html).

   The teacher picks a curriculum (British now; American and IB "coming soon"),
   a year group (FS1, FS2, Year 1 to Year 6) and, when signed in, one of their
   classes. The table of which games suit which year is
   public/data/curriculum.json.

   Where the choice is kept:
   - always in this browser (localStorage "ritmoStage"), for next time;
   - with a class picked, also on the class (classes.curriculum, .year_group),
     through /api/teacher/classes. A class's saved choice wins over the
     browser's, so "3A = British · Year 3" follows the teacher to any computer.
   A link may set the year for this visit: ?year=Y3 (and &cur=british).

   RitmoStage.start({bar, here, autoOpen, onChange}) loads everything, draws the
   bar ("3A · British · Year 3 · Change") into the element `bar`, opens the
   picker if nothing is chosen yet (autoOpen), and calls onChange(stage, band)
   now and after every change. stage: {curriculum, year, classId, className}
   or null. here: 'cm' (Class Mode) or 'lr' (Little Ritmo): picking a year
   that belongs to the other page goes there. */
(function () {
  'use strict';
  var KEY = 'ritmoStage';
  var DATA = null, CLASSES = null, ST = null, O = null, draft = null, msg = '';

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function token() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (/^sb-.+-auth-token$/.test(k)) { var v = JSON.parse(localStorage.getItem(k) || 'null'); if (v && v.access_token) return v.access_token; }
      }
    } catch (e) {}
    return null;
  }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function store(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function cur(id) { return (DATA.curricula || []).filter(function (c) { return c.id === id; })[0] || null; }
  function years(c) { return (DATA.years || {})[c] || []; }
  function yearOf(c, y) { return years(c).filter(function (x) { return x.id === y; })[0] || null; }
  function band(c, y) { return ((DATA.bands || {})[c] || []).filter(function (b) { return b.years.indexOf(y) >= 0; })[0] || null; }
  function early(y) { return y === 'FS1' || y === 'FS2'; }
  function valid(s) { var c = s && cur(s.curriculum); return !!(c && c.ready && yearOf(s.curriculum, s.year)); }
  function label(s) {
    if (!valid(s)) return '';
    return cur(s.curriculum).name + ' · ' + yearOf(s.curriculum, s.year).name;
  }
  function classById(id) { return (CLASSES || []).filter(function (c) { return c.id === id; })[0] || null; }

  function fetchClasses() {
    var t = token();
    if (!t) return Promise.resolve(null);
    return fetch('/api/teacher/classes', { headers: { Authorization: 'Bearer ' + t }, cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return j && Array.isArray(j.classes) ? j.classes : null; })
      .catch(function () { return null; });
  }
  function saveToClass(s) {
    var t = token();
    if (!t || !s.classId) return Promise.resolve(true);
    return fetch('/api/teacher/classes/' + encodeURIComponent(s.classId) + '/stage', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
      body: JSON.stringify({ curriculum: s.curriculum, year_group: s.year })
    }).then(function (r) {
      if (!r.ok) return false;
      var c = classById(s.classId); if (c) { c.curriculum = s.curriculum; c.year_group = s.year; }
      return true;
    }).catch(function () { return false; });
  }

  /* ---------- styles ---------- */
  var css = '' +
    '.rs-bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:rgba(255,255,255,.16);color:#fff;border-radius:16px;padding:8px 10px 8px 16px;font:700 16px/1.3 Nunito,system-ui,sans-serif}' +
    '.rs-bar b{font-family:Fredoka,Nunito,sans-serif;font-weight:600;font-size:18px}' +
    '.rs-bar button{margin-inline-start:auto;background:#fff;color:#1f4fd8;border:0;border-radius:12px;min-height:40px;padding:6px 16px;font:800 15px Nunito,system-ui,sans-serif;cursor:pointer}' +
    '.rs-back{position:fixed;inset:0;z-index:50;background:rgba(9,20,60,.62);display:grid;place-items:center;padding:16px;overflow:auto}' +
    '.rs-box{background:#fff;color:#0d1b3a;border-radius:28px;width:min(760px,100%);padding:clamp(18px,3.4vw,34px);box-shadow:0 18px 0 #163a9e;font:600 16px/1.45 Nunito,system-ui,sans-serif;position:relative}' +
    '.rs-box h2{font:600 clamp(28px,4vw,40px)/1.05 Fredoka,Nunito,sans-serif;margin:0 0 4px}' +
    '.rs-box h3{font:600 20px Fredoka,Nunito,sans-serif;margin:20px 0 8px}' +
    '.rs-box .rs-sub{margin:0;color:#44527a}' +
    '.rs-row{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}' +
    '.rs-row.y{grid-template-columns:repeat(auto-fill,minmax(104px,1fr))}' +
    '.rs-box button{font:inherit;cursor:pointer;border:0;border-radius:16px;min-height:52px;padding:10px 14px;background:#e9efff;color:#0d1b3a;text-align:center}' +
    '.rs-box button b{display:block;font:600 22px Fredoka,Nunito,sans-serif}' +
    '.rs-box button small{display:block;font-size:13px;opacity:.75}' +
    '.rs-box button[aria-pressed=true]{background:#1f4fd8;color:#fff}' +
    '.rs-box button:disabled{opacity:.5;cursor:not-allowed}' +
    '.rs-box button:focus-visible{outline:4px solid #ffd23f;outline-offset:3px}' +
    '.rs-soon{display:inline-block;margin-top:4px;background:#ffd23f;color:#0d1b3a;border-radius:999px;padding:1px 10px;font-size:12px;font-weight:800}' +
    '.rs-note{margin:8px 0 0;font-size:14px;color:#44527a}' +
    '.rs-err{margin:12px 0 0;color:#b3261e;font-weight:800}' +
    '.rs-done{width:100%;margin-top:22px;background:#ffd23f!important;font:600 24px Fredoka,Nunito,sans-serif!important;min-height:62px!important;box-shadow:0 6px 0 #c99a00}' +
    '.rs-x{position:absolute;top:12px;right:12px;min-height:44px!important;width:44px;padding:0!important;font-size:22px!important;background:#e9efff}';
  function addCss() { if (document.getElementById('rs-css')) return; var s = document.createElement('style'); s.id = 'rs-css'; s.textContent = css; document.head.appendChild(s); }

  /* ---------- bar ---------- */
  function paintBar() {
    if (!O || !O.bar) return;
    if (valid(ST)) {
      O.bar.innerHTML = '<div class="rs-bar">' + (ST.className ? '<b>' + esc(ST.className) + '</b><span aria-hidden="true">·</span>' : '') +
        '<span>' + esc(label(ST)) + '</span><button type="button" data-rs="open">Change</button></div>';
    } else {
      O.bar.innerHTML = '<div class="rs-bar"><span>Choose the curriculum and year group to see the right games.</span><button type="button" data-rs="open">Choose</button></div>';
    }
  }

  /* ---------- picker ---------- */
  function open() {
    draft = valid(ST) ? { curriculum: ST.curriculum, year: ST.year, classId: ST.classId || null } : { curriculum: 'british', year: null, classId: (ST && ST.classId) || null };
    msg = '';
    var back = document.getElementById('rs-back');
    if (!back) { back = document.createElement('div'); back.id = 'rs-back'; back.className = 'rs-back'; document.body.appendChild(back); back.addEventListener('click', onPick); back.addEventListener('keydown', onKey); }
    back.hidden = false;
    paintBox();
    var f = back.querySelector('button[aria-pressed=true]') || back.querySelector('.rs-box button:not(:disabled)');
    if (f) f.focus();
  }
  function close() { var b = document.getElementById('rs-back'); if (b) b.hidden = true; }
  function paintBox() {
    var back = document.getElementById('rs-back'); if (!back) return;
    var h = '<div class="rs-box" role="dialog" aria-modal="true" aria-labelledby="rs-h">';
    if (valid(ST)) h += '<button type="button" class="rs-x" data-rs="close" aria-label="Close">×</button>';
    h += '<h2 id="rs-h">Who are you teaching?</h2><p class="rs-sub">Ritmo shows the games that suit the year group, at the right level. You can still change the level.</p>';
    h += '<h3>1 · Curriculum</h3><div class="rs-row">' + DATA.curricula.map(function (c) {
      return '<button type="button" data-rs="cur" data-v="' + c.id + '" aria-pressed="' + (draft.curriculum === c.id) + '"' + (c.ready ? '' : ' disabled') + '><b>' + esc(c.name) + '</b><small>' + esc(c.blurb) + '</small>' + (c.ready ? '' : '<span class="rs-soon">Coming soon</span>') + '</button>';
    }).join('') + '</div>';
    h += '<h3>2 · Year group</h3><div class="rs-row y">' + years(draft.curriculum).map(function (y) {
      return '<button type="button" data-rs="year" data-v="' + y.id + '" aria-pressed="' + (draft.year === y.id) + '"><b>' + esc(y.name) + '</b><small>ages ' + esc(y.ages) + '</small></button>';
    }).join('') + '</div>';
    var b = draft.year && band(draft.curriculum, draft.year);
    if (b) h += '<p class="rs-note">' + esc(b.note) + (early(draft.year) ? ' Opens Little Ritmo.' : '') + '</p>';
    if (CLASSES && CLASSES.length) {
      h += '<h3>3 · Class <span style="font:600 14px Nunito,sans-serif;color:#44527a">(saves this choice for the class)</span></h3><div class="rs-row">' + CLASSES.map(function (c) {
        var l = valid({ curriculum: c.curriculum, year: c.year_group }) ? label({ curriculum: c.curriculum, year: c.year_group }) : 'not set yet';
        return '<button type="button" data-rs="cls" data-v="' + c.id + '" aria-pressed="' + (draft.classId === c.id) + '"><b>' + esc(c.name) + '</b><small>' + esc(l) + '</small></button>';
      }).join('') + '<button type="button" data-rs="cls" data-v="" aria-pressed="' + (!draft.classId) + '"><b>No class</b><small>this computer only</small></button></div>';
    } else if (CLASSES) {
      h += '<p class="rs-note">Your choice is kept on this computer. Add a class in your dashboard to save it for that class.</p>';
    } else {
      h += '<p class="rs-note">Your choice is kept on this computer. Sign in as a teacher to save it for one of your classes.</p>';
    }
    if (msg) h += '<p class="rs-err" role="alert">' + esc(msg) + '</p>';
    h += '<button type="button" class="rs-done" data-rs="done"' + (draft.year ? '' : ' disabled') + '>' + (draft.year ? 'Show the games' : 'Pick a year group') + '</button></div>';
    back.innerHTML = h;
  }
  function onKey(e) { if (e.key === 'Escape' && valid(ST)) close(); }
  function onPick(e) {
    var t = e.target.closest('[data-rs]'); if (!t || t.disabled) return;
    var a = t.getAttribute('data-rs'), v = t.getAttribute('data-v');
    if (a === 'close') return close();
    if (a === 'cur') { draft.curriculum = v; if (!yearOf(v, draft.year)) draft.year = null; }
    if (a === 'year') draft.year = v;
    if (a === 'cls') {
      draft.classId = v || null;
      var c = classById(v);
      if (c && valid({ curriculum: c.curriculum, year: c.year_group })) { draft.curriculum = c.curriculum; draft.year = c.year_group; }
    }
    if (a === 'done') return done();
    msg = '';
    paintBox();
    var again = document.querySelector('#rs-back [data-rs="' + a + '"][data-v="' + (v || '') + '"]'); if (again) again.focus();
  }
  function done() {
    var c = classById(draft.classId);
    var s = { curriculum: draft.curriculum, year: draft.year, classId: c ? c.id : null, className: c ? c.name : null };
    var btn = document.querySelector('#rs-back .rs-done'); if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
    saveToClass(s).then(function (ok) {
      if (!ok) { msg = 'Could not save this for ' + (c ? c.name : 'the class') + '. It is kept on this computer; try again later.'; s.classId = null; s.className = null; }
      apply(s, true);
      if (ok) close(); else paintBox();
    });
  }
  function apply(s, picked) {
    ST = s; store(s); paintBar();
    if (picked && O.here && early(s.year) !== (O.here === 'lr')) { location.href = early(s.year) ? '/little-ritmo' : '/class-mode'; return; }
    if (O.onChange) O.onChange(valid(ST) ? ST : null, valid(ST) ? band(ST.curriculum, ST.year) : null);
  }

  function start(opts) {
    O = opts || {}; addCss();
    if (O.bar) O.bar.addEventListener('click', function (e) { if (e.target.closest('[data-rs="open"]')) open(); });
    return Promise.all([
      fetch('/data/curriculum.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }),
      fetchClasses()
    ]).then(function (r) {
      DATA = r[0]; CLASSES = r[1];
      var s = load();
      if (s && s.classId) {
        var c = classById(s.classId);
        if (c) { s.className = c.name; if (valid({ curriculum: c.curriculum, year: c.year_group })) { s.curriculum = c.curriculum; s.year = c.year_group; } }
        else if (CLASSES) { s.classId = null; s.className = null; }
      }
      var q = new URLSearchParams(location.search), qy = q.get('year');
      if (qy) {
        var t = { curriculum: q.get('cur') || (s && s.curriculum) || 'british', year: qy, classId: null, className: null };
        if (s && s.curriculum === t.curriculum && s.year === t.year) t = s;
        if (valid(t)) s = t;
      }
      if (!valid(s)) s = null;
      // A year for the other page doesn't count here: Little Ritmo asks again.
      if (s && O.here === 'lr' && !early(s.year)) s = null;
      ST = s; if (s) store(s);
      paintBar();
      if (O.onChange) O.onChange(ST, ST ? band(ST.curriculum, ST.year) : null);
      if (!ST && O.autoOpen) open();
      return ST;
    }).catch(function () {
      if (O.bar) O.bar.innerHTML = '';
      if (O.onChange) O.onChange(null, null);
      return null;
    });
  }

  window.RitmoStage = {
    start: start, open: open,
    get: function () { return ST; },
    band: function () { return ST ? band(ST.curriculum, ST.year) : null; },
    label: function () { return label(ST); },
    early: early
  };
})();
