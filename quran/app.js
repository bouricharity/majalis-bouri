(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var UA = navigator.userAgent, TV = /SMART-?TV|SmartTV|Tizen|Web0S|WebOS|NetCast|HbbTV|BRAVIA|AFT[A-Z]|Android ?TV|GoogleTV|CrKey|VIDAA|Hisense/i.test(UA);
  var canMic = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.isSecureContext && window.WebAssembly);
  var hash = location.hash.slice(1), role = 'view', room = '', link = null, session = null, tilawa = null, mic = null, lock = null, last = null, busy = false, pend = null;

  // ——— العرض ———
  function autoMode() { return $('stage').clientWidth > $('stage').clientHeight * 1.12 ? 'spread' : 'page'; }
  var SIZES = [0, 20, 40, 60, 80, 100], zoom = 0; try { zoom = +localStorage.getItem('quranZoom') || 0; if (SIZES.indexOf(zoom) < 0) zoom = 0; } catch (e) {}
  function applyMode() {
    sidebar();
    Mushaf.mode(autoMode()); Mushaf.zoom(zoom); $('size').hidden = !Mushaf.canZoom(); Mushaf.render();
    $('sizeNow').textContent = zoom ? 'الخط +' + zoom + '%' : 'حجم الخط';
    $('smaller').setAttribute('aria-disabled', zoom === 0); $('bigger').setAttribute('aria-disabled', zoom === 100);
  }
  function resize(d) { zoom = SIZES[Math.max(0, Math.min(5, SIZES.indexOf(zoom) + d))]; try { localStorage.setItem('quranZoom', zoom); } catch (e) {} applyMode(); }
  function head() {
    var s = Mushaf.state(), sr = s.pos && s.pages.indexOf(Mushaf.pageOf(s.pos.s, s.pos.a, s.pos.w)) >= 0 ? s.pos.s : QURAN.starts[s.page - 1][0];
    $('sura').textContent = 'سورة ' + QURAN.names[sr - 1];
    $('meta').textContent = (s.pos && sr === s.pos.s ? 'الآية ' + s.pos.a + '، ' : '') + 'الجزء ' + Mushaf.juz(s.page) + '، صفحة ' + (s.pages.length > 1 ? s.pages[0] + ' و' + s.pages[1] : s.page);
  }
  function status(t, live) { $('statusText').textContent = t; $('status').className = 'status' + (live ? ' live' : ''); }
  function save() { try { localStorage.setItem('quranPage', Mushaf.state().page); } catch (e) {} }
  // قفزة بعيدة تحتاج تأكيد من قراءة ثانية قريبة منها، حتى ما تتقلب الصفحة بالغلط
  function follow(s, a, w) {
    if (!Mushaf.valid(s, a, w)) return;
    var idx = function (x) { var n = x[1]; for (var i = 0; i < x[0] - 1; i++) n += QURAN.counts[i]; return n; }, n = idx([s, a]);
    if (last !== null && (n < last - 1 || n > last + 2)) { if (pend === null || Math.abs(pend - n) > 1) { pend = n; return; } }
    pend = null; last = n; Mushaf.at(s, a, w); save();
    if (role === 'mic') micPos(s, a, w);
  }

  // ——— المجلس ———
  var host = null, sideOff = false, SCALE = [.7, 1, 1.3], sideN = 1; try { sideN = +(localStorage.getItem('quranSideSize') || 1); if (!SCALE[sideN]) sideN = 1; sideOff = localStorage.getItem('quranSide') === '0'; } catch (e) {}
  function findHost(id) { return typeof MAJALIS === 'undefined' ? null : MAJALIS.filter(function (x) { return x.id === id; })[0] || null; }
  function when(h) {
    var n = h.nights.map(function (x) { return 'ليلة ' + x; }).join(' و');
    return h.open === 'only' ? n + ' فقط' : h.open === 'half' ? 'النصف الأول من رمضان' : (n ? n + '، و' : '') + 'مفتوح طوال الشهر';
  }
  function pics(h, all) { return h.photos.slice(0, all ? 3 : 1).map(function (p) { return '<img src="../' + esc(p) + '" alt="">'; }).join(''); }
  function address(h) { return 'منزل&nbsp;' + esc(h.house) + '، طريق&nbsp;' + esc(h.road) + '، مجمع&nbsp;' + esc(h.block); }
  function banner() { return host ? '<div class="maj">' + pics(host) + '<div><span>' + esc(host.title) + '</span><b>' + esc(host.name) + '</b><span>' + address(host) + '</span></div></div>' : ''; }
  function setHost(id) {
    var h = findHost(id); if (!h || h === host) return;
    host = h; $('host').setAttribute('aria-label', 'معلومات ' + h.title + ' ' + h.name);
    $('host').innerHTML = pics(h) + '<span><i>' + esc(h.title) + '</i><b>' + esc(h.name) + '</b></span>'; sideHtml(); document.title = h.title + ' ' + h.name + '، متابعة التلاوة'; applyMode();
  }
  function hostInfo() {
    var h = host;
    open('<div class="maj full">' + pics(h, true) + '<div><span>' + esc(h.title) + '</span><b id="ct">' + esc(h.name) + '</b></div></div><dl><dt>العنوان</dt><dd>' + address(h) + '</dd>' + (h.place ? '<dt>مكان الدرس</dt><dd>' + esc(h.place) + '</dd>' : '') + '<dt>الليلة الرسمية</dt><dd>' + esc(when(h)) + '</dd>' + (h.note ? '<dt>تنويه</dt><dd>' + esc(h.note) + '</dd>' : '') + '</dl><div class="row"><button type="button" class="btn main" data-x data-first>رجوع للمصحف</button><a class="btn" href="../#' + esc(h.id) + '">بطاقة المجلس في الدليل</a></div>', 'host');
    on('[data-x]', shut);
  }
  // اللوحة الجانبية: تاخذ المساحة الفاضية جنب الصفحتين، فما يصغر خط المصحف على شاشة التلفاز
  function wide() { return innerWidth >= 900 && innerWidth / innerHeight >= 1.5; }
  function row(t, v) { return '<dt>' + t + '</dt><dd>' + v + '</dd>'; }
  function sideHtml() {
    var h = host, q = qrcode(0, 'M'); q.addData(new URL('../#' + h.id, location.href).href); q.make();
    $('sideBody').innerHTML = '<div class="face' + (h.photos.length > 1 ? ' two' : '') + '">' + h.photos.slice(0, 2).map(function (p) { return '<img src="../' + esc(p) + '" alt="">'; }).join('') + '</div><p class="ttl">' + esc(h.title) + '</p><h2>' + esc(h.name) + '</h2><dl>' +
      (h.place ? row('مكان الدرس', esc(h.place)) : '') + row('العنوان', address(h)) + row('الليلة الرسمية', esc(when(h))) + (h.more || []).map(function (x) { return row('انتقال الدرس', esc(x.label) + (x.house ? '، ' + address(x) : '')); }).join('') + (h.instagram ? row('إنستغرام', '<bdi dir="ltr">@' + esc(h.instagram) + '</bdi>') : '') + (h.note ? '<dt>تنويه</dt><dd class="note">' + esc(h.note) + '</dd>' : '') +
      '</dl><div class="scan"><div>' + q.createSvgTag({ scalable: true, margin: 0 }) + '</div><p>امسح الرمز بجوالك لصفحة المجلس وموقعه</p></div>';
  }
  function sidebar() {
    var s = $('side'), can = !!host && wide(), show = can && !sideOff;
    $('host').hidden = !host || show; s.hidden = !show;
    if (!show) return;
    var W = innerWidth, H = s.parentNode.clientHeight, w = Math.round(SCALE[sideN] * Math.min(W * .34, Math.max(W * .24, W - 1.35 * H - 64))), b = $('sideBody'), f = Math.min(w / 15, H / 24), min = f * .5;
    s.style.width = w + 'px'; $('sideLess').setAttribute('aria-disabled', sideN === 0); $('sideMore').setAttribute('aria-disabled', sideN === 2); s.classList.remove('tight');
    for (s.style.fontSize = f + 'px'; b.scrollHeight > b.clientHeight + 1 && f > min; s.style.fontSize = f + 'px') { f *= .96; if (f < w / 22) s.classList.add('tight'); }
  }
  function toggleSide(off) { sideOff = off; try { localStorage.setItem('quranSide', off ? '0' : '1'); } catch (e) {} applyMode(); $(off ? 'host' : 'sideBtn').focus(); }
  $('host').onclick = function () { if (wide()) toggleSide(false); else hostInfo(); };
  function sizeSide(d) { sideN = Math.max(0, Math.min(2, sideN + d)); try { localStorage.setItem('quranSideSize', sideN); } catch (e) {} applyMode(); }
  $('sideLess').onclick = function () { sizeSide(-1); }; $('sideMore').onclick = function () { sizeSide(1); };
  $('sideBtn').onclick = function () { toggleSide(true); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (host) applyMode(); });

  // ——— النوافذ ———
  var pop = null;
  function open(html, name) { $('card').innerHTML = html; $('veil').hidden = false; pop = name; var f = $('card').querySelector('[data-first]') || $('card').querySelector('button'); if (f) f.focus(); }
  function shut() { $('veil').hidden = true; pop = null; if (document.activeElement) document.activeElement.blur(); }
  function on(sel, fn) { var e = $('card').querySelector(sel); if (e) e.onclick = fn; }
  var CLOSE = '<button type="button" class="btn" data-x>تصفّح المصحف فقط</button>';
  function start() {
    var here = '<button type="button" class="pick' + (TV ? '' : ' first') + '" data-here' + (TV ? '' : ' data-first') + '><b>المايكروفون في هذا الجهاز</b><span>للجوال أو اللابتوب أو جهاز أندرويد موصول بالتلفاز</span></button>';
    var phone = '<button type="button" class="pick' + (TV ? ' first' : '') + '" data-phone' + (TV ? ' data-first' : '') + '><b>الجوال مايكروفون، وهذي الشاشة للعرض</b><span>امسح الرمز بجوال القارئ، والتلفاز يتبعه</span></button>';
    open(banner() + '<h1 id="ct">متابعة التلاوة</h1><p class="lead">القارئ يقرأ، والمصحف يفتح الصفحة ويحدد الآية للحاضرين.</p>' + (TV ? phone + (canMic ? here : '') : (canMic ? here : '') + phone) +
      '<div class="row"><button type="button" class="btn" data-code>عندي رمز التلفاز</button>' + CLOSE + '</div>', 'start');
    on('[data-here]', function () { listen(false); }); on('[data-phone]', tv); on('[data-code]', enter); on('[data-x]', shut);
  }
  function suras() {
    open('<h1 id="ct">السور</h1><div class="suras">' + QURAN.names.map(function (n, i) { return '<button type="button" data-s="' + (i + 1) + '">' + (i + 1) + '. ' + esc(n) + '</button>'; }).join('') + '</div><div class="row"><button type="button" class="btn" data-x>إغلاق</button></div><p class="fine">الرسم العثماني وخطوط المصحف من مجمع الملك فهد، برواية حفص. نص المقارنة من Tanzil. التعرّف بمحرّك Tilawa المفتوح، <a href="NOTICE-tilawa.md">التراخيص</a>.</p>', 'suras');
    $('card').querySelector('.suras').onclick = function (e) { var b = e.target; if (b.getAttribute('data-s')) { Mushaf.clear(); last = pend = null; Mushaf.go(Mushaf.pageOf(+b.getAttribute('data-s'), 1, 1)); save(); shut(); } };
    on('[data-x]', shut);
  }

  // ——— التلفاز ———
  var wasUp = false, dropped = false, seenMic = 0, tick = null;
  function oldRoom() { try { var r = (localStorage.getItem('quranRoom') || '').split('|'); return r[0] === new Date().toDateString() ? Link.clean(r[1]) : ''; } catch (e) { return ''; } } // نفس الرمز طول اليوم، حتى لو انعاد تحميل التلفاز
  function tv() {
    role = 'tv'; room = room || oldRoom() || Link.code(); try { localStorage.setItem('quranRoom', new Date().toDateString() + '|' + room); } catch (e) {}
    var url = location.origin + location.pathname + '#mic=' + room + (host ? '&m=' + host.id : ''), q = qrcode(0, 'M'); q.addData(url); q.make();
    open(banner() + '<div class="pair"><div class="qr">' + q.createSvgTag({ scalable: true, margin: 0 }) + '</div><div><h1 id="ct">امسح الرمز بجوال القارئ</h1><ol><li>افتح كاميرا الجوال وامسح الرمز.</li><li>اضغط «ابدأ الاستماع» واسمح بالمايكروفون.</li><li>حط الجوال قريب من القارئ.</li></ol><p>أو اكتب الرمز في صفحة المتابعة:</p><span class="code">' + room.slice(0, 4) + ' ' + room.slice(4) + '</span><p class="fine" id="net">جاري تجهيز الربط…</p></div></div><div class="row"><button type="button" class="btn" data-x data-first>إغلاق</button></div>', 'pair');
    on('[data-x]', shut);
    if (link) return;
    link = Link.join(room, 'tv', function (m) {
      seenMic = Date.now(); if (!host && typeof m.g === 'string') setHost(m.g); // الجوال يعرّف التلفاز بالمجلس
      if (pop === 'pair') shut();
      if (m.t === 'bye') { seenMic = 0; status('توقف الاستماع في الجوال'); return; }
      if (m.p) follow(m.p[0], m.p[1], m.p[2]);
      status(m.l ? 'يتابع القارئ' : 'يستمع، بانتظار التلاوة', true);
    }, function (up) { if ($('net')) $('net').textContent = up ? 'جاهز للربط.' : 'جاري الاتصال بخادم الربط…'; if (up) { if (dropped) status('رجع الاتصال'); wasUp = true; dropped = false; } else if (wasUp && !dropped) { dropped = true; status('انقطع الاتصال، جاري المحاولة'); } });
    tick = setInterval(function () { link.send({ t: 'tv' }); if (seenMic && Date.now() - seenMic > 12000) { seenMic = 0; status('انقطع الاتصال بالجوال'); } }, 3000);
    $('micBtn').textContent = 'رمز الربط'; wake();
  }

  // ——— المايكروفون ———
  function enter() {
    open('<h1 id="ct">اكتب رمز التلفاز</h1><p class="lead">الرمز ظاهر على شاشة التلفاز، 8 خانات.</p><input class="field" id="codeIn" autocomplete="off" autocapitalize="characters" maxlength="9" aria-label="رمز التلفاز"><p class="err" id="codeErr" hidden>الرمز ناقص أو غير صحيح.</p><div class="row"><button type="button" class="btn main" data-ok>ربط</button><button type="button" class="btn" data-x>رجوع</button></div>', 'enter');
    $('codeIn').focus();
    var ok = function () { var c = Link.clean($('codeIn').value); if (!c) { $('codeErr').hidden = false; return; } room = c; micIntro(); };
    on('[data-ok]', ok); on('[data-x]', start); $('codeIn').onkeydown = function (e) { if (e.key === 'Enter') ok(); };
  }
  function micIntro() {
    open(banner() + '<h1 id="ct">الجوال مايكروفون التلفاز</h1><p class="lead">حط الجوال قريب من القارئ وخل الشاشة مفتوحة.</p>' + (canMic ? '<button type="button" class="pick first" data-go data-first><b>ابدأ الاستماع</b><span>بيطلب منك السماح بالمايكروفون</span></button>' : '<p class="err">هذا المتصفح ما يدعم المايكروفون. افتح الرابط من Chrome أو Safari.</p>') + '<p class="fine">الصوت يتحلل داخل الجوال وما ينرسل لأي مكان. اللي يوصل للتلفاز رقم الآية فقط. أول مرة ينزل ملف التعرّف، حوالي 42 ميجابايت.</p>', 'intro');
    on('[data-go]', function () { listen(true); });
  }
  function fail(title, text, again) { open('<h1 id="ct">' + title + '</h1><p class="lead">' + text + '</p><div class="row"><button type="button" class="btn main" data-again data-first>حاول مرة ثانية</button><button type="button" class="btn" data-x>إغلاق</button></div>', 'fail'); on('[data-again]', again); on('[data-x]', shut); }
  var mod = null;
  function code() { return mod = mod || new Function('u', 'return import(u)')(new URL('engine.js', location.href).href).catch(function (e) { mod = null; throw e; }); } // ينزل قبل الضغط، لأن آيفون يشترط فتح المايكروفون مع اللمسة
  function engine() {
    if (tilawa) return Promise.resolve(tilawa);
    return code().then(function (E) { return E.load(function (p) { var b = $('dl'), t = $('dlt'); if (b) { b.style.width = Math.round(p.fraction * 100) + '%'; t.textContent = (p.stage === 'model' ? 'ملف التعرّف' : 'نص المقارنة') + '، ' + Math.round(p.fraction * 100) + '%'; } }); }).then(function (t) { return tilawa = t; });
  }
  var levelAt = 0;
  function listen(remote, feed) {
    if (busy) return; busy = true;
    var prep = null, stopAsk = false;
    code().then(function (E) {
      if (!feed) { prep = E.prepareMicrophone(); prep.stream.catch(function () {}); }
      open('<h1 id="ct">جاري التجهيز</h1><p class="lead">' + (feed ? 'تجربة بتلاوة مسجلة.' : 'اسمح باستخدام المايكروفون إذا طلب منك المتصفح.') + '</p><div class="bar"><i id="dl"></i></div><p class="fine" id="dlt">تحميل محرّك التعرّف</p>', 'load');
      return Promise.all([engine(), prep ? prep.stream : null]);
    }).then(function (r) {
      session = r[0].startFreeRecitation(); role = remote ? 'mic' : 'here'; last = pend = null;
      session.subscribe(function (e) {
        if (e.type !== 'position') return;
        var c = e.observed && e.observed[0], ok = e.state === 'locked' && c && c.word;
        if (ok) { follow(c.word.surah, c.word.ayah, c.word.word); status('يتابع القارئ', true); } else if (e.state === 'lost' || e.state === 'acquiring') status('يستمع ويبحث عن الآية', true);
        locked = !!ok;
      });
      if (feed) return feed(session);
      return r[0].listen(session, { prepared: prep, onLevel: function (db) { var n = Date.now(); if (n - levelAt > 120 && $('lvl')) { levelAt = n; $('lvl').style.width = Math.max(3, Math.min(100, (db + 62) * 2)) + '%'; } } }).then(function (m) { mic = m; });
    }).then(function () {
      busy = false; wake(); status('يستمع، ابدأ التلاوة', true); $('micBtn').textContent = 'إيقاف';
      if (remote) remoteOn(); else shut();
    }).catch(function (e) {
      busy = false; if (prep) try { prep.release(); } catch (x) {}
      var n = e && (e.reason || e.name) || '';
      if (/denied|NotAllowed|Security/.test(n)) fail('المايكروفون غير مسموح', 'اسمح بالمايكروفون من إعدادات الموقع في المتصفح، ثم حاول مرة ثانية.', function () { listen(remote); });
      else if (/unavailable|NotFound|NotReadable|insecure/.test(n)) fail('ما لقينا مايكروفون', TV ? 'أغلب التلفزيونات ما تعطي المواقع المايكروفون. استخدم الجوال مايكروفون بدل التلفاز.' : 'تأكد إن المايكروفون موصول وما يستخدمه تطبيق ثاني.', TV ? tv : function () { listen(remote); });
      else { console.error(e); fail('تعذّر تشغيل التعرّف', 'تأكد من الإنترنت وحاول مرة ثانية. إذا تكرر، جرّب متصفح Chrome محدّث.', function () { listen(remote); }); }
    });
  }
  var locked = false, seenTv = 0;
  function remoteOn() {
    open('<h1 id="ct" class="center">الجوال يستمع</h1><p class="lead center" id="tvState">جاري الربط بالتلفاز…</p><div class="now-at" id="at">بانتظار التلاوة</div><div class="bar"><i id="lvl"></i></div><p class="fine center">خل الشاشة مفتوحة والجوال قريب من القارئ.</p><div class="row"><button type="button" class="btn main" data-stop>إيقاف الاستماع</button></div>', 'remote');
    on('[data-stop]', stop);
    if (!link) link = Link.join(room, 'mic', function (m) { if (m.t === 'tv') { seenTv = Date.now(); tvState(); } }, function () { beat(); });
    clearInterval(tick); tick = setInterval(beat, 2500); beat();
  }
  function tvState() { if ($('tvState')) $('tvState').textContent = Date.now() - seenTv < 10000 ? 'متصل بالتلفاز' : 'بانتظار التلفاز، تأكد إن صفحة الرمز مفتوحة'; }
  function beat() { if (role !== 'mic' || !link) return; var p = Mushaf.state().pos; link.send({ t: 'pos', p: p && last !== null ? [p.s, p.a, p.w || 1] : null, l: locked ? 1 : 0, g: host ? host.id : undefined }); tvState(); }
  var sent = 0, sendT = null;
  function micPos(s, a) { if ($('at')) $('at').textContent = 'سورة ' + QURAN.names[s - 1] + '، الآية ' + a; clearTimeout(sendT); var wait = Math.max(0, 220 - (Date.now() - sent)); sendT = setTimeout(function () { sent = Date.now(); beat(); }, wait); }
  function stop() {
    if (role === 'mic' && link) { link.send({ t: 'bye' }); var l = link; setTimeout(function () { l.close(); }, 400); link = null; clearInterval(tick); }
    var m = mic, s = session; mic = session = null; locked = false;
    if (m) m.stop().catch(function () {}); else if (s) s.end().catch(function () {});
    if (window.quranDemoStop) window.quranDemoStop();
    var wasMic = role === 'mic'; role = 'view'; $('micBtn').textContent = 'ابدأ المتابعة'; status('الاستماع متوقف');
    if (lock) { lock.release().catch(function () {}); lock = null; }
    if (wasMic) micIntro();
  }
  function wake() { if (navigator.wakeLock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').then(function (l) { lock = l; }).catch(function () {}); }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && (session || role === 'tv')) wake(); });

  // تجربة بتلاوة مسجلة: #demo=36:1-12
  var AUDIO = [
    function (k) { var n = +k.slice(3); for (var i = 0; i < +k.slice(0, 3) - 1; i++) n += QURAN.counts[i]; return 'https://cdn.islamic.network/quran/audio/128/ar.husary/' + n + '.mp3'; },
    function (k) { return 'https://mirrors.quranicaudio.com/everyayah/Husary_128kbps/' + k + '.mp3'; },
    function (k) { return 'https://everyayah.com/data/Husary_128kbps/' + k + '.mp3'; }];
  function grab(k, j) { return fetch(AUDIO[j](k)).then(function (r) { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }).catch(function (e) { if (j + 1 < AUDIO.length) return grab(k, j + 1); throw e; }); }
  function demo(s, a, b) {
    var urls = []; for (var i = a; i <= b; i++) urls.push(('00' + s).slice(-3) + ('00' + i).slice(-3));
    listen(!!room, function (session) {
      var ctx = new AudioContext(), dead = false, chain = Promise.resolve(), t = 0;
      window.quranDemoStop = function () { dead = true; ctx.close(); };
      (function next(i) {
        if (dead || i >= urls.length) return;
        grab(urls[i], 0).then(function (x) { return ctx.decodeAudioData(x); }).then(function (buf) {
          var d = buf.getChannelData(0), n = Math.round(buf.sampleRate * .1), k = 0, t0 = performance.now();
          var src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination); src.start();
          (function pump() { if (dead) return; var due = (performance.now() - t0) / 100; while (k * n < d.length && k < due) { session.pushAudio(d.slice(k * n, (k + 1) * n), buf.sampleRate).catch(function () {}); k++; } if (k * n < d.length) setTimeout(pump, 50); else next(i + 1); })();
        }).catch(function (e) { status('تعذّر تشغيل التلاوة المسجلة: ' + (e.name || '') + ' ' + (e.message || '')); console.error(e); });
      })(0);
    });
  }

  // ——— التحكم ———
  $('next').onclick = function () { Mushaf.turn(1); save(); }; $('prev').onclick = function () { Mushaf.turn(-1); save(); };
  $('bigger').onclick = function () { resize(1); }; $('smaller').onclick = function () { resize(-1); };
  $('goBtn').onclick = suras;
  $('micBtn').onclick = function () { if (session) stop(); else if (role === 'tv') tv(); else start(); };
  document.addEventListener('keydown', function (e) {
    var k = e.key || '', c = e.keyCode;
    if (pop) { if (k === 'Escape' || c === 10009 || c === 461) { if (pop !== 'load' && pop !== 'remote' && pop !== 'intro') { e.preventDefault(); shut(); } return; }
      if (/^Arrow/.test(k) && e.target.tagName !== 'INPUT') { var b = Array.prototype.slice.call($('card').querySelectorAll('button')), i = b.indexOf(document.activeElement), step = k === 'ArrowDown' || k === 'ArrowLeft' ? 1 : -1; if (b.length) { b[(i + step + b.length) % b.length].focus(); e.preventDefault(); } } return; }
    // بالريموت: السهم فوق يوصل للأزرار، وتحت يرجع للصفحة
    if (k === '+' || k === '=') return resize(1);
    if (k === '-') return resize(-1);
    if (!/^Arrow/.test(k)) { if (k === 'Enter' && document.activeElement === document.body) { $('bigger').offsetParent ? $('bigger').focus() : $('micBtn').focus(); e.preventDefault(); } return; }
    e.preventDefault();
    var nav = [$('smaller'), $('bigger'), $('goBtn'), $('micBtn'), $('host'), $('sideBtn'), $('sideLess'), $('sideMore')].filter(function (b) { return b.offsetParent; }), at = nav.indexOf(document.activeElement);
    if (at >= 0) { if (k === 'ArrowDown') nav[at].blur(); else if (k !== 'ArrowUp') nav[(at + (k === 'ArrowLeft' ? 1 : -1) + nav.length) % nav.length].focus(); return; }
    if (k === 'ArrowLeft') $('next').onclick(); else if (k === 'ArrowRight') $('prev').onclick();
    else if (k === 'ArrowUp') { if (!Mushaf.scroll(-1)) nav[0].focus(); }
    else if (!Mushaf.scroll(1)) { if (Mushaf.zoomed()) $('next').onclick(); else nav[0].focus(); }
  });
  var st = $('stage'), x0 = null, y0 = 0, yl = 0;
  st.addEventListener('wheel', function (e) { Mushaf.pan(e.deltaY); }, { passive: true });
  st.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; y0 = yl = e.touches[0].clientY; st.classList.add('drag'); }, { passive: true });
  st.addEventListener('touchmove', function (e) { var t = e.touches[0].clientY; Mushaf.pan(yl - t); yl = t; }, { passive: true });
  st.addEventListener('touchend', function (e) { st.classList.remove('drag'); if (x0 === null) return; var t = e.changedTouches[0], d = t.clientX - x0; x0 = null; if (Math.abs(d) > 60 && Math.abs(d) > Math.abs(t.clientY - y0) * 1.5) { Mushaf.turn(d > 0 ? 1 : -1); save(); } });
  var idleT; function idle() { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(function () { document.body.classList.add('idle'); }, 4000); }
  ['mousemove', 'keydown', 'touchstart', 'click'].forEach(function (n) { addEventListener(n, idle, { passive: true }); });
  addEventListener('resize', applyMode);
  addEventListener('hashchange', function () { location.reload(); });

  Mushaf.init($('stage'), head);
  var p0 = 1; try { p0 = +localStorage.getItem('quranPage') || 1; } catch (e) {}
  Mushaf.go(p0); applyMode(); status('المصحف جاهز'); idle();
  var m = /mic=([A-Za-z0-9]{8})/.exec(hash), d = /demo=(\d+):(\d+)-(\d+)/.exec(hash);
  var g = /(?:^|&)m=([^&]+)/.exec(hash); if (g) try { setHost(decodeURIComponent(g[1])); } catch (e) {}
  if (m) room = Link.clean(m[1]);
  if (d) { $('veil').hidden = false; open('<h1 id="ct">تجربة بتلاوة مسجلة</h1><p class="lead">بصوت القارئ محمود خليل الحصري.</p><button type="button" class="pick first" data-go data-first><b>شغّل التجربة</b><span>المصحف يتبع التلاوة</span></button>', 'demo'); on('[data-go]', function () { demo(+d[1], +d[2], +d[3]); }); }
  else if (m) micIntro(); else start();
  if (canMic && (!TV || m || d)) code().catch(function () {});
})();
