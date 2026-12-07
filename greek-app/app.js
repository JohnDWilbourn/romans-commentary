/* NT Greek Usage Guide — phone app */
(function () {
  'use strict';
  var view = document.getElementById('view');
  var barTitle = document.getElementById('bar-title');
  var btnBack = document.getElementById('back');
  var btnPrev = document.getElementById('prev');
  var btnNext = document.getElementById('next');
  var META = null, ANCH = null, IDX = null;
  var memo = {};
  var EVIDENCE_SECTION = 'u-manuscript-evidence';
  var deferredInstall = null;

  function get(url, asText) {
    var key = (asText ? 't:' : 'j:') + url;
    if (!memo[key]) {
      memo[key] = fetch(url).then(function (r) {
        if (!r.ok) throw new Error('Could not load ' + url);
        return asText ? r.text() : r.json();
      });
      memo[key].catch(function () { delete memo[key]; });
    }
    return memo[key];
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  /* ---------- normalising for search: no accents, ς=σ, y=u ---------- */
  function norm(s) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/ς/g, 'σ').replace(/y/g, 'u').replace(/[’'ʼ]/g, '');
  }
  function normMap(s) {
    var out = '', map = [];
    for (var i = 0; i < s.length; i++) {
      var n = norm(s[i]);
      for (var k = 0; k < n.length; k++) { out += n[k]; map.push(i); }
    }
    return { s: out, map: map };
  }
  function tokens(q) {
    return norm(q).split(/[\s,.;:·()"“”\[\]—–-]+/).filter(Boolean);
  }

  /* ---------- settings ---------- */
  function applySettings() {
    var tl = localStorage.getItem('tl') !== '0';
    document.body.classList.toggle('no-tl', !tl);
    var fs = parseFloat(localStorage.getItem('fs') || '1');
    document.documentElement.style.setProperty('--fs', fs);
  }

  /* ---------- chrome ---------- */
  function setBar(title, opts) {
    opts = opts || {};
    barTitle.textContent = title;
    btnBack.hidden = !opts.back;
    btnPrev.hidden = !opts.prev; btnNext.hidden = !opts.next;
    btnPrev.onclick = opts.prev ? function () { location.hash = opts.prev; } : null;
    btnNext.onclick = opts.next ? function () { location.hash = opts.next; } : null;
    document.querySelectorAll('#tabs a').forEach(function (a) {
      a.classList.toggle('on', a.getAttribute('data-tab') === opts.tab);
    });
    document.title = title + ' — Greek Usage Guide';
  }
  btnBack.addEventListener('click', function () {
    if (history.length > 1) history.back(); else location.hash = '#/';
  });
  function show(html) {
    view.innerHTML = html;
    window.scrollTo(0, 0);
  }
  function fail(e) {
    show('<p>Something did not load: ' + esc(e.message) + '. If you are offline, open the app once while online so it can save everything on your phone.</p>');
  }

  /* ---------- verse helpers ---------- */
  function verseList(ch) { return (META.verses[String(ch)] || []); }
  function neighbour(ch, v, dir) {
    var list = verseList(ch), i = list.indexOf(v);
    if (i + dir >= 0 && i + dir < list.length) return [ch, list[i + dir]];
    var c2 = ch + dir;
    if (!META.verses[String(c2)]) return null;
    var l2 = verseList(c2);
    return [c2, dir > 0 ? l2[0] : l2[l2.length - 1]];
  }
  function parseRef(q) {
    var m = q.trim().match(/^(?:rom(?:ans)?\.?\s*)?(\d{1,2})\s*[:.\s]\s*(\d{1,2})$/i);
    if (m && META.verses[m[1]] && META.verses[m[1]].indexOf(+m[2]) >= 0) return { ch: +m[1], v: +m[2] };
    m = q.trim().match(/^(?:rom(?:ans)?\.?\s*)?(\d{1,2})$/i);
    if (m && META.verses[m[1]] && /rom/i.test(q)) return { ch: +m[1] };
    return null;
  }

  /* ---------- views ---------- */
  function homeView() {
    setBar('Greek Usage Guide', { tab: 'verses' });
    var m = META.masthead;
    var h = '<div class="home-head"><div class="series-label">' + esc(m.series) + '</div><h1>' + esc(m.title) +
      '</h1><div class="subtitle">' + esc(m.subtitle) + '</div></div>';
    h += '<form class="quick" id="quick"><input type="search" id="qref" placeholder="Verse (3:23) or a word" autocomplete="off"><button class="btn">Go</button></form>';
    if (deferredInstall) h += '<p><button class="btn ghost" id="inst">Install on this phone</button></p>';
    h += '<h2 class="app-h">Choose a chapter</h2><div class="grid">';
    Object.keys(META.verses).forEach(function (c) { h += '<a href="#/c/' + c + '">' + c + '</a>'; });
    h += '</div>';
    show(h);
    document.getElementById('quick').addEventListener('submit', function (e) {
      e.preventDefault();
      var q = document.getElementById('qref').value.trim();
      if (!q) return;
      var r = parseRef(q) || parseRef('Romans ' + q);
      if (r && r.v) location.hash = '#/v/' + r.ch + '/' + r.v;
      else if (r) location.hash = '#/c/' + r.ch;
      else location.hash = '#/find?q=' + encodeURIComponent(q);
    });
    var inst = document.getElementById('inst');
    if (inst) inst.addEventListener('click', doInstall);
  }

  function chapterView(ch) {
    setBar('Romans ' + ch, { back: true, tab: 'verses',
      prev: META.verses[String(ch - 1)] ? '#/c/' + (ch - 1) : null,
      next: META.verses[String(ch + 1)] ? '#/c/' + (ch + 1) : null });
    var h = '<h2 class="app-h">Romans ' + ch + ': choose a verse</h2><div class="grid">';
    verseList(ch).forEach(function (v) { h += '<a href="#/v/' + ch + '/' + v + '">' + v + '</a>'; });
    show(h + '</div>');
  }

  function openUnits(ids) {
    var first = null;
    ids.split(' ').forEach(function (id) {
      var el = document.getElementById(id); if (!el) return;
      var p = el; while (p) { if (p.tagName === 'DETAILS') p.open = true; p = p.parentElement; }
      el.classList.add('ms-flash'); setTimeout(function () { el.classList.remove('ms-flash'); }, 1600);
      if (!first) first = el;
    });
    if (first) first.scrollIntoView({ block: 'center' });
  }

  function verseView(ch, v, anchor) {
    var prev = neighbour(ch, v, -1), next = neighbour(ch, v, 1);
    setBar('Romans ' + ch + ':' + v, { back: true, tab: 'verses',
      prev: prev ? '#/v/' + prev[0] + '/' + prev[1] : null,
      next: next ? '#/v/' + next[0] + '/' + next[1] : null });
    return get('data/v/' + ch + '.json').then(function (chap) {
      var body = chap[String(v)];
      if (!body) { show('<p>Romans ' + ch + ':' + v + ' is not in the Guide.</p>'); return; }
      var h = '<h2 class="v-head">Romans ' + ch + ':' + v + '</h2>' + body;
      h += '<div class="v-nav">' + (prev ? '<a class="btn ghost" href="#/v/' + prev[0] + '/' + prev[1] + '">&#8249; ' + prev[0] + ':' + prev[1] + '</a>' : '<span></span>') +
        '<a class="btn ghost" href="#/c/' + ch + '">Romans ' + ch + '</a>' +
        (next ? '<a class="btn ghost" href="#/v/' + next[0] + '/' + next[1] + '">' + next[0] + ':' + next[1] + ' &#8250;</a>' : '<span></span>') + '</div>';
      h += '<p class="v-credit">Manuscript evidence: International Greek New Testament Project (IGNTP) and ITSEE, University of Birmingham, CC BY 4.0. ' +
        '<a href="#/s/' + EVIDENCE_SECTION + '">How to read this evidence</a></p>';
      show(h);
      if (anchor) openUnits(anchor);
    });
  }

  function sectionView(sid, anchor, hl) {
    var s = META.sections.filter(function (x) { return x.id === sid; })[0];
    if (!s) { show('<p>Section not found.</p>'); return Promise.resolve(); }
    setBar(s.short, { back: true, tab: 'toc' });
    return get('data/s/' + sid + '.html', true).then(function (html) {
      show('<h2 class="s-head">' + (s.num ? '<span class="section-num">' + esc(s.num) + '.</span>' : '') + esc(s.title) + '</h2>' + html);
      var marks = hl ? highlight(view, tokens(hl)) : [];
      var target = anchor ? document.getElementById(anchor) : null;
      if (target) {
        var p = target; while (p) { if (p.tagName === 'DETAILS') p.open = true; p = p.parentElement; }
        if (marks.length) {
          var inside = marks.filter(function (mk) { return mk.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_PRECEDING; });
          target = inside[0] || target;
        }
        target.scrollIntoView({ block: 'start' });
        window.scrollBy(0, -60);
        target.classList.add('flash');
      } else if (marks.length) {
        marks[0].scrollIntoView({ block: 'center' });
      }
    });
  }

  function highlight(root, toks) {
    if (!toks.length) return [];
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), nodes = [], n, out = [];
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      var nm = normMap(node.nodeValue), ranges = [];
      toks.forEach(function (t) {
        var i = nm.s.indexOf(t);
        while (i >= 0) { ranges.push([nm.map[i], nm.map[i + t.length - 1] + 1]); i = nm.s.indexOf(t, i + t.length); }
      });
      if (!ranges.length) return;
      ranges.sort(function (a, b) { return a[0] - b[0]; });
      var frag = document.createDocumentFragment(), pos = 0, text = node.nodeValue;
      ranges.forEach(function (r) {
        if (r[0] < pos) return;
        frag.appendChild(document.createTextNode(text.slice(pos, r[0])));
        var mk = document.createElement('mark'); mk.textContent = text.slice(r[0], r[1]);
        frag.appendChild(mk); out.push(mk); pos = r[1];
      });
      frag.appendChild(document.createTextNode(text.slice(pos)));
      node.parentNode.replaceChild(frag, node);
    });
    return out;
  }

  function tocView() {
    setBar('Contents', { tab: 'toc' });
    var h = '<ul class="toc-list">';
    META.sections.forEach(function (s) {
      var label = (s.num ? '<span class="num">' + esc(s.num) + '.</span>' : '') + esc(s.title);
      if (s.subs && s.subs.length) {
        h += '<li><details><summary>' + label + '</summary><ul><li><a href="#/s/' + s.id + '">Whole section</a></li>';
        s.subs.forEach(function (x) { h += '<li><a href="#/s/' + s.id + '/' + encodeURIComponent(x.a) + '">' + esc(x.t) + '</a></li>'; });
        h += '</ul></details></li>';
      } else {
        h += '<li><a href="#/s/' + s.id + '">' + label + '</a></li>';
      }
      if (s.id === EVIDENCE_SECTION) h += '<li><a href="#/">Manuscript evidence verse by verse</a></li>';
    });
    show(h + '</ul>');
  }

  function loadIndex() {
    if (IDX) return Promise.resolve(IDX);
    return get('data/search.json').then(function (recs) {
      recs.forEach(function (r) { r.n = norm(r.h + ' \u0001 ' + r.x); });
      IDX = recs; return IDX;
    });
  }
  function snippet(text, toks) {
    var nm = normMap(text), at = -1;
    toks.forEach(function (t) { var i = nm.s.indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; });
    var start = at < 0 ? 0 : Math.max(0, nm.map[at] - 70);
    var end = Math.min(text.length, start + 220);
    var part = text.slice(start, end);
    var pm = normMap(part), ranges = [];
    toks.forEach(function (t) {
      var i = pm.s.indexOf(t);
      while (i >= 0) { ranges.push([pm.map[i], pm.map[i + t.length - 1] + 1]); i = pm.s.indexOf(t, i + t.length); }
    });
    ranges.sort(function (a, b) { return a[0] - b[0]; });
    var out = '', pos = 0;
    ranges.forEach(function (r) {
      if (r[0] < pos) return;
      out += esc(part.slice(pos, r[0])) + '<mark>' + esc(part.slice(r[0], r[1])) + '</mark>'; pos = r[1];
    });
    out += esc(part.slice(pos));
    return (start > 0 ? '… ' : '') + out + (end < text.length ? ' …' : '');
  }

  function findView(q) {
    setBar('Search', { tab: 'find' });
    show('<form id="sf"><input type="search" id="sq" placeholder="Greek, transliteration, English, or 3:23" autocomplete="off" value="' + esc(q || '') + '"></form>' +
      '<p class="hint">Accents are not needed. You can type Greek (δικαιοσυνη) or its transliteration (dikaiosunē or dikaiosune).</p><div id="results"></div>');
    var input = document.getElementById('sq'), timer = null;
    document.getElementById('sf').addEventListener('submit', function (e) { e.preventDefault(); input.blur(); run(); });
    input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 220); });
    if (!q) input.focus();
    function run() {
      var val = input.value.trim();
      history.replaceState(null, '', '#/find' + (val ? '?q=' + encodeURIComponent(val) : ''));
      var res = document.getElementById('results');
      if (!val) { res.innerHTML = ''; return; }
      var ref = parseRef(val) || parseRef('Romans ' + val);
      var toks = tokens(val);
      loadIndex().then(function (idx) {
        var h = '';
        if (ref && ref.v) h += '<a class="res" href="#/v/' + ref.ch + '/' + ref.v + '"><div class="rh">Go to Romans ' + ref.ch + ':' + ref.v + '</div></a>';
        else if (ref) h += '<a class="res" href="#/c/' + ref.ch + '"><div class="rh">Go to Romans ' + ref.ch + '</div></a>';
        var hits = [];
        if (toks.length && !(ref && /^\s*(rom\w*\.?\s*)?\d/i.test(val) && toks.every(function (t) { return /^\d+$/.test(t) || /^rom/.test(t); }))) {
          idx.forEach(function (r) {
            for (var i = 0; i < toks.length; i++) if (r.n.indexOf(toks[i]) < 0) return;
            var head = norm(r.h), score = 0;
            toks.forEach(function (t) { if (head.indexOf(t) >= 0) score += 5; var c = r.n.split(t).length - 1; score += Math.min(c, 5); });
            hits.push({ r: r, score: score });
          });
        }
        var verses = hits.filter(function (x) { return x.r.k === 'v'; });
        var entries = hits.filter(function (x) { return x.r.k !== 'v'; }).sort(function (a, b) { return b.score - a.score; });
        var qs = '?h=' + encodeURIComponent(val);
        if (entries.length) {
          h += '<div class="res-group">In the Guide (' + entries.length + ')</div>';
          entries.slice(0, 80).forEach(function (x) {
            h += '<a class="res" href="#/s/' + x.r.r.split('/').map(encodeURIComponent).join('/') + qs + '"><div class="rh">' + esc(x.r.h) + '</div><div class="rs">' + snippet(x.r.x, toks) + '</div></a>';
          });
          if (entries.length > 80) h += '<p class="hint">Showing the first 80. Add another word to narrow the list.</p>';
        }
        if (verses.length) {
          h += '<div class="res-group">In the Greek text of Romans (' + verses.length + ')</div>';
          verses.slice(0, 60).forEach(function (x) {
            var cv = x.r.r.split(':');
            h += '<a class="res" href="#/v/' + cv[0] + '/' + cv[1] + '"><div class="rh">' + esc(x.r.h) + '</div><div class="rs">' + snippet(x.r.x, toks) + '</div></a>';
          });
          if (verses.length > 60) h += '<p class="hint">Showing the first 60 verses.</p>';
        }
        if (!h) h = '<p class="hint">Nothing found for “' + esc(val) + '”.</p>';
        if (input.value.trim() === val) res.innerHTML = h;
      }).catch(fail);
    }
    if (q) run();
  }

  function aboutView() {
    setBar('About', { tab: 'about' });
    var m = META.masthead, tl = localStorage.getItem('tl') !== '0';
    var h = '<div class="about"><div class="home-head"><div class="series-label">' + esc(m.series) + '</div><h1>' + esc(m.title) + '</h1>' +
      '<div class="subtitle">' + esc(m.subtitle) + '</div></div>';
    h += '<h2 class="app-h">Settings</h2>';
    h += '<label class="setting"><span>Show transliteration after Greek</span><input type="checkbox" id="tlbox"' + (tl ? ' checked' : '') + '></label>';
    h += '<div class="setting"><span>Text size</span><span class="size-btns"><button class="btn ghost" id="fsm">A&minus;</button><button class="btn ghost" id="fsp">A+</button></span></div>';
    h += '<h2 class="app-h">On this phone</h2><p id="offline">Checking…</p>';
    if (deferredInstall) h += '<p><button class="btn" id="inst">Install on this phone</button></p>';
    h += '<h2 class="app-h">Sources</h2>';
    h += '<p>Manuscript evidence: International Greek New Testament Project (IGNTP) and the Institute for Textual Scholarship and Electronic Editing (ITSEE), University of Birmingham, <em>An apparatus of selected Greek witnesses in Romans</em>, version 1.1 (11 May 2024), doi:10.25500/edata.bham.00001112, licensed CC BY 4.0. Full details are in <a href="#/s/' + EVIDENCE_SECTION + '">The Text of Romans: Manuscript Evidence</a>.</p>';
    h += '<p class="lsb">' + META.lsb + '</p>';
    h += '<p class="lsb">Typefaces: EB Garamond and Cinzel, SIL Open Font License.</p>';
    h += '<p>The full Guide is also on the web at <a href="https://commentary.intelligencereport.info/rom-nt-greek-guide.html" target="_blank" rel="noopener">commentary.intelligencereport.info</a>.</p></div>';
    show(h);
    document.getElementById('tlbox').addEventListener('change', function (e) {
      localStorage.setItem('tl', e.target.checked ? '1' : '0'); applySettings();
    });
    function size(d) {
      var fs = Math.min(1.5, Math.max(0.8, parseFloat(localStorage.getItem('fs') || '1') + d));
      localStorage.setItem('fs', fs.toFixed(2)); applySettings();
    }
    document.getElementById('fsm').addEventListener('click', function () { size(-0.1); });
    document.getElementById('fsp').addEventListener('click', function () { size(0.1); });
    var inst = document.getElementById('inst');
    if (inst) inst.addEventListener('click', doInstall);
    offlineStatus().then(function (t) { var el = document.getElementById('offline'); if (el) el.innerHTML = t; });
  }

  function offlineStatus() {
    if (!('serviceWorker' in navigator) || !window.caches) return Promise.resolve('<span class="status-no">This browser cannot save the app for offline use.</span>');
    return caches.keys().then(function (keys) {
      var k = keys.filter(function (x) { return x.indexOf('greek-guide-app-') === 0; })[0];
      if (!k) return '<span class="status-no">Not saved yet. Keep the app open while online for a minute.</span>';
      return caches.open(k).then(function (c) { return c.keys(); }).then(function (entries) {
        return '<span class="status-ok">Saved on this phone for use with no connection</span> (' + entries.length + ' files, version ' + esc(k.replace('greek-guide-app-', '')) + ').';
      });
    });
  }

  function doInstall() {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    deferredInstall.userChoice.finally(function () { deferredInstall = null; route(); });
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); deferredInstall = e;
    var h = location.hash;
    if (h === '' || h === '#/' || h.indexOf('#/about') === 0) route();
  });

  /* ---------- router ---------- */
  function route() {
    var raw = location.hash.replace(/^#/, '') || '/';
    var qi = raw.indexOf('?'), path = qi >= 0 ? raw.slice(0, qi) : raw;
    var params = new URLSearchParams(qi >= 0 ? raw.slice(qi + 1) : '');
    var p = path.split('/').filter(Boolean).map(decodeURIComponent);
    try {
      if (!p.length) return homeView();
      if (p[0] === 'c') return chapterView(+p[1]);
      if (p[0] === 'v') return verseView(+p[1], +p[2], p[3]).catch(fail);
      if (p[0] === 's') return sectionView(p[1], p[2], params.get('h')).catch(fail);
      if (p[0] === 'find') return findView(params.get('q') || '');
      if (p[0] === 'toc') return tocView();
      if (p[0] === 'about') return aboutView();
      if (p[0] === 'go') {
        var id = p[1], dest = ANCH[id];
        if (!dest) return homeView();
        location.replace('#/' + dest + '/' + encodeURIComponent(id));
        return;
      }
      homeView();
    } catch (e) { fail(e); }
  }

  /* clicks on a word in the verse text open its place in the evidence */
  view.addEventListener('click', function (e) {
    var a = e.target.closest('a.ms-w, a.ms-add');
    if (!a || !a.getAttribute('data-u')) return;
    e.preventDefault();
    openUnits(a.getAttribute('data-u'));
  });

  applySettings();
  Promise.all([get('data/meta.json'), get('data/anchors.json')]).then(function (r) {
    META = r[0]; ANCH = r[1];
    window.addEventListener('hashchange', route);
    route();
  }).catch(fail);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () {});
    });
  }
})();
