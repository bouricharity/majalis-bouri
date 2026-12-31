/* عرض صفحات المصحف وتظليل الآية. مكتوب بصيغة تناسب متصفحات التلفاز القديمة */
var Mushaf = (function () {
  var FONT = window.QURAN_FONTS || 'https://cdn.jsdelivr.net/npm/quran-qcf4@1.1.0/fonts-woff2/', EM = 16.35, JUZ = [1, 22, 42, 62, 82, 102, 121, 142, 162, 182, 201, 222, 242, 262, 282, 302, 322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582];
  var stage, mode = 'page', zoom = 0, big = false, cols = 1, y = 0, page = 1, pos = null, cache = {}, loaded = {}, onChange = function () {}, shown = [];
  // جدول: أي صفحة تبدأ منها كل كلمة
  function pageOf(s, a, w) {
    var lo = 0, hi = 603, S = QURAN.starts;
    while (lo < hi) { var m = (lo + hi + 1) >> 1, t = S[m]; if (t[0] < s || (t[0] === s && (t[1] < a || (t[1] === a && t[2] <= (w || 1))))) lo = m; else hi = m - 1; }
    return lo + 1;
  }
  function valid(s, a, w) { return s >= 1 && s <= 114 && a >= 1 && a <= QURAN.counts[s - 1] && (w === undefined || (w >= 1 && w <= 140)) && s % 1 === 0 && a % 1 === 0; }
  function juz(p) { var j = 0; while (j < 30 && JUZ[j] <= p) j++; return j; }
  function font(n) {
    if (loaded[n]) return loaded[n];
    var f = new FontFace(n === 'S' ? 'QS' : 'Q' + n, 'url(' + FONT + (n === 'S' ? 'QCF4_QBSML' : 'QCF4_Hafs_' + (n < 10 ? '0' : '') + n + '_W') + '.woff2)');
    loaded[n] = f.load().then(function (x) { document.fonts.add(x); }).catch(function (e) { delete loaded[n]; throw e; });
    return loaded[n];
  }
  function parse(p) {
    var st = QURAN.starts[p - 1], s = st[0], a = st[1], w = st[2] - 1;
    return QURAN.pages[p - 1].split('|').map(function (l) {
      if (l[0] === 'H') return { t: 'head', s: +l.slice(1) };
      if (l[0] === 'B') return { t: 'bism', c: l[1] };
      var out = [];
      for (var i = 0; i < l.length; i++) {
        if (l[i] === '.') { out.push({ c: l[++i], k: s + ':' + a, w: 0 }); a++; w = 0; if (a > QURAN.counts[s - 1]) { s++; a = 1; } }
        else if (l[i] === '^') out.push({ c: l[++i], k: s + ':' + a, w: 0 });
        else if (l[i] === '*') out.push({ c: l[++i], k: '', w: 0 });
        else out.push({ c: l[i], k: s + ':' + a, w: ++w });
      }
      return { t: 'text', g: out };
    });
  }
  function build(p) {
    if (cache[p]) return cache[p];
    var el = document.createElement('div'), F = QURAN.fonts[p - 1], L = parse(p), words = {};
    el.className = 'mp' + (p < 3 ? ' open' : ''); el.setAttribute('lang', 'ar');
    var hl = document.createElement('div'); hl.className = 'hl'; el.appendChild(hl);
    L.forEach(function (l) {
      var d = document.createElement('div'); d.className = 'ln ' + l.t;
      if (l.t === 'head') { var h = document.createElement('span'); h.style.fontFamily = 'QS'; h.textContent = String.fromCharCode(0xF100 + l.s - 1); d.setAttribute('aria-label', 'سورة ' + QURAN.names[l.s - 1]); d.appendChild(h); }
      else if (l.t === 'bism') { // كلمات البسملة من أول الفاتحة. رمز البسملة الجاهز في الخط قطعة وحدة طويلة، وويندوز يشوّهها إذا كبرت
        d.setAttribute('aria-label', 'بسم الله الرحمن الرحيم');
        QURAN.pages[0].split('|')[1].slice(0, 4).split('').forEach(function (c) { var b = document.createElement('span'); b.style.fontFamily = 'Q1'; b.textContent = c; d.appendChild(b); });
      }
      else l.g.forEach(function (g) {
        var x = document.createElement('span'); x.textContent = g.c; x.style.fontFamily = 'Q' + F; d.appendChild(x);
        if (g.k) (words[g.k] = words[g.k] || []).push({ el: x, w: g.w, ln: d });
      });
      el.appendChild(d);
    });
    var ready = Promise.all([font(F), font('S'), font(1)]).then(function () { el.classList.add('ok'); return el; });
    var o = cache[p] = { el: el, hl: hl, words: words, ready: ready, p: p };
    ready.catch(function () { delete cache[p]; });
    var keys = Object.keys(cache); if (keys.length > 12) keys.forEach(function (k) { if (Math.abs(k - p) > 4 && !cache[k].el.parentNode) delete cache[k]; });
    return o;
  }
  function pagesFor(p) { return cols > 1 ? (p % 2 ? [p, p + 1] : [p - 1, p]) : [p]; }
  // الحجم: 0 صفحة كاملة، و100 أكبر حجم يملأ عرض الشاشة
  function ems() { var W = stage.clientWidth, H = stage.clientHeight, n = mode === 'spread' ? 2 : 1, w = EM + 1.5, min = Math.min(W * .985 / n / w, H * .985 / (15 * 1.66 + 1.2)); return { min: min, max: Math.max(min, W * .985 / w), w: w, W: W }; }
  function canZoom() { var e = ems(); return e.max > e.min * 1.25; }
  function size() {
    var e = ems(), z = canZoom() ? zoom : 0, em = e.min + (e.max - e.min) * z / 100;
    big = z > 0; cols = mode === 'spread' && 2 * e.w * em <= e.W ? 2 : 1;
    stage.className = 'stage ' + (cols > 1 ? 'spread' : 'page') + (big ? ' zoom' : '');
    stage.style.fontSize = em + 'px'; stage.style.setProperty('--lh', big ? 1.75 : 1.66);
    // ويندوز يشوّه الحرف إذا زاد عرضه عن 512 بكسل، واسم السورة عريض
    stage.style.setProperty('--head', Math.min(em * .92, 130 / (window.devicePixelRatio || 1)) + 'px');
  }
  function maxY() { return shown.length ? Math.max(0, shown[0].el.offsetHeight - stage.clientHeight) : 0; }
  function setY(n) { y = big ? Math.max(0, Math.min(maxY(), n)) : 0; shown.forEach(function (o) { o.el.style.transform = big ? 'translateY(' + -y + 'px)' : ''; }); }
  function fit(o) { // يوزع الكلمات على عرض السطر، ويصغّر السطر الطويل شعرة
    var ls = o.el.querySelectorAll('.text');
    for (var i = 0; i < ls.length; i++) {
      var l = ls[i], sum = 0, k = l.children, box = l.clientWidth; l.style.fontSize = '';
      for (var j = 0; j < k.length; j++) sum += k[j].getBoundingClientRect().width;
      l.classList.toggle('mid', sum < box * .9);
      if (sum > box) l.style.fontSize = (box / sum * .998) + 'em';
    }
  }
  function render() {
    if (!stage) return;
    size();
    var want = pagesFor(page).filter(function (p) { return p <= 604; }), key = cols + '-' + zoom + '-' + want.join();
    if (stage.getAttribute('data-k') !== key) {
      stage.setAttribute('data-k', key); stage.innerHTML = ''; shown = want.map(build); setY(0);
      shown.forEach(function (o) { stage.appendChild(o.el); });
    }
    shown.forEach(function (o) { o.ready.then(function () { if (o.el.parentNode) { fit(o); mark(); } }).catch(function () { stage.setAttribute('data-err', '1'); setTimeout(function () { stage.removeAttribute('data-k'); render(); }, 4000); }); });
    [want[want.length - 1] + 1, want[0] - 1].forEach(function (p) { if (p > 0 && p < 605) font(QURAN.fonts[p - 1]).catch(function () {}); });
    onChange();
  }
  function mark() {
    var target = null;
    shown.forEach(function (o) {
      var old = o.el.querySelectorAll('.now'), i; for (i = 0; i < old.length; i++) old[i].classList.remove('now');
      var list = pos && o.words[pos.s + ':' + pos.a]; o.hl.innerHTML = '';
      if (!list || !o.el.classList.contains('ok')) return;
      var rows = [], box = o.el.getBoundingClientRect();
      list.forEach(function (x) {
        var r = x.el.getBoundingClientRect(), last = rows[rows.length - 1];
        if (!last || last.ln !== x.ln) rows.push(last = { ln: x.ln, l: r.left, r: r.right, t: x.ln.getBoundingClientRect() });
        last.l = Math.min(last.l, r.left); last.r = Math.max(last.r, r.right);
        if (x.w && x.w === pos.w) { x.el.classList.add('now'); target = x.ln; }
      });
      rows.forEach(function (r) { var d = document.createElement('i'); d.style.cssText = 'left:' + (r.l - box.left) + 'px;width:' + (r.r - r.l) + 'px;top:' + (r.t.top - box.top) + 'px;height:' + r.t.height + 'px'; o.hl.appendChild(d); });
      if (!target) target = rows[0].ln;
    });
    if (target) setY(target.offsetTop - stage.clientHeight * .3); else setY(y);
  }
  return {
    init: function (el, cb) { stage = el; onChange = cb || onChange; },
    mode: function (m) { mode = m; }, zoom: function (z) { if (z !== undefined) zoom = z; return zoom; }, canZoom: canZoom,
    go: function (p) { page = Math.max(1, Math.min(604, p)); render(); },
    turn: function (d) { this.go(page + d * cols); },
    scroll: function (d) { var o = y; setY(y + d * stage.clientHeight * .6); return Math.abs(y - o) > 3; }, pan: function (dy) { setY(y + dy); }, zoomed: function () { return big; },
    at: function (s, a, w) { if (!valid(s, a, w)) return false; pos = { s: s, a: a, w: w || 0 }; var p = pageOf(s, a, w); if (pagesFor(page).indexOf(p) < 0) { page = p; render(); } else { page = p; mark(); onChange(); } return true; },
    clear: function () { pos = null; mark(); }, render: render, pageOf: pageOf, valid: valid, juz: juz,
    state: function () { return { page: page, pos: pos, mode: mode, pages: pagesFor(page) }; }
  };
})();
