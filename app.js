{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

// «ليلة الجمعة» هي مساء الخميس، وبعد منتصف الليل تبقى نفس الليلة حتى الفجر
const tonight = () => { const d = new Date(); return DAYS[(d.getDay() + (d.getHours() < 4 ? 0 : 1)) % 7]; };

// توحيد الحروف حتى يلقى البحث «ابو هاني» و«أبوهاني»
const norm = s => String(s).toLowerCase()
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/[\u064B-\u0652\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و');
const tight = s => norm(s).replace(/[\s()._@-]/g, '');

const items = MAJALIS.map(m => {
  const spots = [m, ...(m.more || []).filter(x => x.house)];
  return { m,
    text: tight([m.title, m.name, m.place, m.note, m.instagram, ...(m.more || []).map(x => x.label), ...(m.phones || []).map(p => p.name)].filter(Boolean).join(' ')),
    nums: spots.flatMap(s => [s.house, s.road, s.block]).map(norm),
    tels: (m.phones || []).map(p => p.tel) };
});
const state = { q: '', block: '', night: '', road: '' };

// 0 لا يطابق، 2 رقم مطابق تماماً، 1 مطابقة عادية
function score(it) {
  const { m } = it;
  if (state.block && m.block !== state.block) return 0;
  if (state.road && m.road !== state.road) return 0;
  if (state.night && !m.nights.includes(state.night)) return 0;
  const words = norm(state.q).split(/\s+/).map(tight).filter(Boolean);
  if (!words.length) return 1;
  const digits = words.join('');
  if (/^\d{6,}$/.test(digits)) return it.tels.some(t => t.startsWith(digits.replace(/^(00)?973/, ''))) ? 1 : 0;
  let best = 1;
  for (const w of words) {
    if (/^\d+$/.test(w)) {
      if (it.nums.includes(w)) best = 2;
      else if (!it.nums.some(n => n.startsWith(w))) return 0;
    } else if (!it.text.includes(w)) return 0;
  }
  return best;
}

function when(m) {
  const n = m.nights.map(d => 'ليلة ' + d).join(' و');
  if (m.open === 'only') return `<b>${esc(n)} فقط</b>`;
  if (m.open === 'half') return '<b>النصف الأول من رمضان</b>';
  return n ? `<span><b>${esc(n)}</b>، ومفتوح طوال الشهر</span>` : '<span>مفتوح طوال الشهر</span>';
}
const plate = s => `<div class="plate"><span><i>منزل</i><bdi>${esc(s.house)}</bdi></span><span><i>طريق</i><bdi>${esc(s.road)}</bdi></span><span><i>مجمع</i><bdi>${esc(s.block)}</bdi></span></div>`;
const ic = {
  call: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h3.2l1.5 4-2 1.7a12 12 0 0 0 6.1 6.1l1.7-2 4 1.5V18a2.5 2.5 0 0 1-2.7 2.5A15.6 15.6 0 0 1 3.5 6.2 2.5 2.5 0 0 1 6 3.5Z"/></svg>',
  chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.2-4.2A8 8 0 1 1 8.300 18.900Z"/><path d="M9 9.500c0 3 2.500 5.500 5.500 5.500"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4m0 0L8 8m4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21c4.500-5 7-8.200 7-11.200A7 7 0 0 0 5 9.800C5 12.800 7.500 16 12 21Z"/><circle cx="12" cy="9.800" r="2.400"/></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9a2.800 2.800 0 0 0-4-4L4 16v4Z"/><path d="m13.500 6.500 4 4"/></svg>',
  insta: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4.500"/><circle cx="12" cy="12" r="3.600"/><path d="M16.600 7.400h.01"/></svg>',
  quran: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.500C10 5 7 4.500 3.500 4.500v13c3.500 0 6.500.5 8.500 2 2-1.500 5-2 8.500-2v-13C17 4.500 14 5 12 6.500Zm0 0v13"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>' };

const badges = m => m.instagram || (m.album || []).length ? `<p class="has">${m.instagram ? `<span>${ic.insta}إنستغرام</span>` : ''}${(m.album || []).length ? `<span>${m.album.length === 1 ? 'صورة' : m.album.length === 2 ? 'صورتان' : `${m.album.length} ${m.album.length <= 10 ? 'صور' : 'صورة'}`}</span>` : ''}</p>` : '';
const card = m => `<a class="card" href="#${esc(m.id)}">
  <img src="${esc(m.photos[0] || 'assets/blank.svg')}" alt="" loading="lazy" width="84" height="105">
  <div><p class="t">${esc(m.title)}</p><h2>${esc(m.name)}</h2>
  <p class="when">${when(m)}${m.nights.includes(tonight()) ? '<span class="now">الليلة</span>' : ''}</p>${badges(m)}</div>
  ${plate(m)}</a>`;

function draw() {
  const hit = items.map(it => [score(it), it.m]).filter(x => x[0]);
  hit.sort((a, b) => b[0] - a[0]);
  $('list').innerHTML = hit.map(x => card(x[1])).join('');
  const n = hit.length;
  $('count').textContent = n === 0 ? '' : n === 1 ? 'مجلس واحد' : n === 2 ? 'مجلسان' : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'مجالس' : 'مجلساً'}`;
  if (n && state.night) $('count').textContent += `، ليلتها الرسمية ليلة ${state.night}. أغلب المجالس الأخرى مفتوحة طوال الشهر.`;
  $('empty').hidden = n > 0;
  street();
  $('clear').hidden = !state.q;
  for (const b of $('blocks').children) b.setAttribute('aria-pressed', b.dataset.v === state.block);
  for (const b of $('nights').children) b.setAttribute('aria-pressed', b.dataset.v === state.night);
}

// ترتيب الليالي يبدأ من ليلة السبت مثل أسبوع القرية
const roadName = r => VMap.has(r) ? VMap.title(r) : /^\d+$/.test(r) ? 'طريق ' + r : r;
function fillRoads() {
  const rs = [...new Set(MAJALIS.filter(m => !state.block || m.block === state.block).map(m => m.road))].sort((a, b) => (+a || 1e5) - (+b || 1e5));
  if (!rs.includes(state.road)) state.road = '';
  $('road').innerHTML = '<option value="">كل الطرق</option>' + rs.map(r => `<option value="${esc(r)}">${esc(roadName(r))}</option>`).join('');
  $('road').value = state.road;
}
// خريطة مصغّرة فوق القائمة: للطريق المختار أو المكتوب رقمه في البحث، أو للمجمع المختار
let shown = '', view = null;
const blockRoads = b => new Set(MAJALIS.filter(m => m.block === b && m.road.length === 4 && VMap.has(m.road)).map(m => m.road));
function street() {
  const typed = norm(state.q).trim(), r = state.road || (MAJALIS.some(m => m.road === typed) ? typed : '');
  const key = r && VMap.has(r) ? 'r' + r : !r && state.block && blockRoads(state.block).size ? 'b' + state.block : '';
  $('road').classList.toggle('on', !!state.road);
  $('street').hidden = !key;
  if (key === shown) return;
  shown = key;
  if (!key) return;
  const one = key[0] === 'r', name = one ? VMap.title(r) : 'مجمع ' + state.block;
  $('streetName').textContent = name;
  $('streetTip').hidden = one;
  $('streetClear').textContent = one ? 'كل الطرق' : 'كل المجمعات';
  $('street').classList.toggle('area', !one);
  $('streetMap').href = 'map.html' + (one ? '#' + key : '');
  $('streetMap').setAttribute('aria-label', `افتح ${name} في خريطة القرية`);
  paintStreet(); VMap.ready().then(paintStreet);
}
function paintStreet() {
  if (!shown) return;
  const c = $('streetMap').firstElementChild, w = c.clientWidth, h = c.clientHeight, k = shown.slice(1);
  if (shown[0] === 'r') { view = VMap.roadView(k, w, h); VMap.paint(c, view, { road: k, pins: MAJALIS.filter(m => m.road === k && m.at).map(m => m.at) }); return; }
  const active = blockRoads(k); let b = [1e9, 1e9, -1e9, -1e9];
  for (const r of active) { const q = VMap.box(r, 25); b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; }
  view = VMap.fit(b, w, h, 1.4); VMap.paint(c, view, { active });
}
$('streetMap').onclick = e => { // في خريطة المجمع: الضغط على طريق يختاره
  if (shown[0] !== 'b' || !e.detail) return;
  e.preventDefault();
  const c = $('streetMap').firstElementChild, q = c.getBoundingClientRect();
  const r = VMap.near(view.x + (e.clientX - q.left - c.clientWidth / 2) / view.s, view.y + (e.clientY - q.top - c.clientHeight / 2) / view.s, 24 / view.s, blockRoads(shown.slice(1)));
  if (r) { state.road = $('road').value = r; draw(); toList(); }
};
addEventListener('resize', paintStreet);

const blocks = [...new Set(MAJALIS.map(m => m.block))].sort();
const nights = ['السبت', ...DAYS.slice(0, 6)].filter(d => MAJALIS.some(m => m.nights.includes(d)));
$('blocks').innerHTML = `<button type="button" data-v="">الكل</button>` + blocks.map(b => `<button type="button" data-v="${esc(b)}" aria-label="مجمع ${esc(b)}">${esc(b)}</button>`).join('');
$('nights').innerHTML = `<button type="button" data-v="">كل الليالي</button>` + nights.map(d => `<button type="button" data-v="${d}">ليلة ${d}${d === tonight() ? ' <small>الليلة</small>' : ''}</button>`).join('');

function toList() {
  const y = document.querySelector('.hero').offsetHeight; // الشريط لاصق، فموقعه الأصلي تحت الترويسة
  if (scrollY > y) scrollTo({ top: y, behavior: 'instant' });
}
$('blocks').onclick = e => { const b = e.target.closest('button'); if (b) { state.block = b.dataset.v; fillRoads(); draw(); toList(); } };
$('nights').onclick = e => { const b = e.target.closest('button'); if (b) { state.night = b.dataset.v; draw(); } };
$('q').oninput = () => { state.q = $('q').value; draw(); toList(); };
$('q').onkeydown = e => { if (e.key === 'Enter') $('q').blur(); };
$('clear').onclick = () => { $('q').value = state.q = ''; draw(); $('q').focus(); };
$('reset').onclick = () => { $('q').value = state.q = state.block = state.night = state.road = ''; fillRoads(); draw(); };
$('road').onchange = () => { state.road = $('road').value; draw(); toList(); };
$('streetClear').onclick = () => {
  if (shown[0] === 'b') { state.block = ''; fillRoads(); }
  else { if (!state.road) $('q').value = state.q = ''; state.road = $('road').value = ''; }
  draw(); toList();
};

const nice = t => t.length === 8 ? t.slice(0, 4) + ' ' + t.slice(4) : t;
const map = s => s.map ? `<a class="act alt" href="${esc(s.map)}" target="_blank" rel="noopener">${ic.pin}الموقع على الخريطة</a>` : '';
function sheet(m) {
  const stops = (m.more || []).map(s => `<div class="stop"><p class="big">${esc(s.label)}</p>${s.house ? plate(s) : ''}${map(s)}</div>`).join('');
  const tels = (m.phones || []).map(p => /^\d{8}$/.test(p.tel)
    ? `<div class="tel"><p>${esc(p.name)}<br><bdi dir="ltr">${nice(p.tel)}</bdi></p><a class="act" href="tel:+973${p.tel}" aria-label="اتصال ب${esc(p.name)}">${ic.call}</a><a class="act alt" href="https://wa.me/973${p.tel}" target="_blank" rel="noopener" aria-label="واتساب ${esc(p.name)}">${ic.chat}</a></div>`
    : `<div class="tel"><p>${esc(p.name)}<br><bdi dir="ltr">${esc(p.tel)}</bdi><em>الرقم يحتاج تأكيد</em></p></div>`).join('');
  $('sheetBody').innerHTML = `<div class="top"><div class="pics">${m.photos.map(p => `<img src="${esc(p)}" alt="">`).join('')}</div>
    <button class="x" type="button" data-close aria-label="إغلاق">${ic.x}</button>
    <div class="who"><p>${esc(m.title)}</p><h2 id="sheetName">${esc(m.name)}</h2></div></div>
    <div class="in">
    <section class="stop"><h3>عنوان المجلس</h3>${plate(m)}${VMap.has(m.road) ? `<a class="mini" href="map.html#r${esc(m.road)}" aria-label="افتح ${esc(VMap.title(m.road))} في خريطة القرية"><canvas></canvas><span dir="ltr">© OpenStreetMap</span></a>` : ''}${map(m)}</section>
    ${(m.album || []).length ? `<section><h3>ألبوم المجلس</h3><div class="album">${m.album.map((p, i) => `<button type="button" data-pic="${i}" aria-label="صورة ${i + 1} من ${m.album.length}"><img src="${esc(p)}" alt="" loading="lazy"></button>`).join('')}</div></section>` : ''}
    ${m.place ? `<section><h3>مكان الدرس</h3><p class="big">${esc(m.place)}</p></section>` : ''}
    <section><h3>الليلة الرسمية</h3><p class="when big">${when(m)}</p></section>
    ${stops ? `<section><h3>تنقّل المجلس</h3>${stops}</section>` : ''}
    ${tels ? `<section><h3>هواتف التواصل</h3>${tels}</section>` : ''}
    ${m.instagram ? `<section><h3>حساب المجلس في إنستغرام</h3><a class="ig" href="https://www.instagram.com/${esc(m.instagram)}" target="_blank" rel="noopener">${ic.insta}<bdi dir="ltr">@${esc(m.instagram)}</bdi></a>${m.feed ? `<div class="feed"><iframe src="https://www.instagram.com/${esc(m.instagram)}/embed/" title="آخر منشورات المجلس في إنستغرام" loading="lazy" scrolling="no"></iframe></div>` : ''}</section>` : ''}
    ${m.note ? `<section><h3>تنويه</h3><p>${esc(m.note)}</p></section>` : ''}
    <a class="act wide" href="quran/#m=${esc(m.id)}">${ic.quran}<span>متابعة التلاوة في هذا المجلس</span></a>
    <div class="acts"><button class="act alt" type="button" data-share>${ic.share}<span>مشاركة</span></button><button class="act alt" type="button" data-edit>${ic.edit}<span>تعديل</span></button></div></div>`;
  $('sheetBody').querySelector('[data-edit]').onclick = () => openForm(m);
  for (const b of $('sheetBody').querySelectorAll('[data-pic]')) b.onclick = () => {
    $('reel').innerHTML = m.album.map((p, i) => `<img src="${esc(p)}" alt="صورة ${i + 1} من ${m.album.length}">`).join('');
    $('viewer').showModal();
    $('reel').children[b.dataset.pic].scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' });
  };
  $('sheetBody').querySelector('[data-share]').onclick = async e => {
    const lab = e.currentTarget.querySelector('span'), url = location.href.split('#')[0] + '#' + m.id;
    const text = `${m.title} ${m.name}\nمنزل ${m.house}، طريق ${m.road}، مجمع ${m.block}`;
    if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (err) { if (err.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text + '\n' + url); lab.textContent = 'تم نسخ الرابط'; } catch { lab.textContent = 'تعذّر النسخ'; }
  };
}

// رابط مستقل لكل مجلس، وزر الرجوع يغلق البطاقة
const dlg = $('sheet');
let opened = false;
function route() {
  const m = MAJALIS.find(x => x.id === decodeURIComponent(location.hash.slice(1)));
  if (m) { sheet(m); if (!dlg.open) dlg.showModal(); $('sheetBody').scrollTop = 0; mini(m); document.documentElement.style.overflow = 'hidden'; }
  else if (dlg.open) dlg.close();
}
$('list').addEventListener('click', e => { if (e.target.closest('.card')) opened = true; });
dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
dlg.addEventListener('close', () => {
  document.documentElement.style.overflow = '';
  if (location.hash.length > 1) opened ? history.back() : history.replaceState(null, '', location.pathname + location.search);
  opened = false;
});
addEventListener('hashchange', route);

$('viewer').addEventListener('click', e => { if (e.target.tagName !== 'IMG') $('viewer').close(); });
$('reel').onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); $('reel').scrollBy({ left: d * $('reel').clientWidth, behavior: 'smooth' }); } };

// نموذج التعديل: يرسل الحقول اللي تغيّرت فقط
const FIELDS = ['title', 'name', 'house', 'road', 'block', 'place', 'open', 'instagram', 'map', 'note'];
let editing = null;
$('days').innerHTML = DAYS.map(d => `<label><input type="checkbox" value="${d}" id="n-${DAYS.indexOf(d)}"><span>${d}</span></label>`).join('');
function openForm(m) {
  editing = m;
  $('editForm').reset();
  $('editName').textContent = m ? 'تعديل بيانات المجلس' : 'إضافة مجلس';
  $('editFor').textContent = m ? `${m.title} ${m.name}` : '';
  if (m) {
    for (const k of FIELDS) $('f-' + k).value = m[k] || '';
    for (const c of $('days').querySelectorAll('input')) c.checked = m.nights.includes(c.value);
  }
  $('picsHint').hidden = true; $('editErr').hidden = true;
  $('edit').showModal(); $('editForm').scrollTop = 0;
}
$('addNew').onclick = () => openForm(null);
$('f-pics').onchange = () => { $('picsHint').hidden = !$('f-pics').checked; };
$('edit').addEventListener('click', e => { if (e.target.closest('[data-close]')) $('edit').close(); });
$('editForm').onsubmit = e => {
  e.preventDefault();
  $('editErr').hidden = true;
  const v = Object.fromEntries(FIELDS.map(k => [k, norm2($('f-' + k).value)]));
  v.instagram = REQ.insta(v.instagram);
  for (const k of ['house', 'road', 'block', 'map']) v[k] = v[k].replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  v.nights = [...$('days').querySelectorAll('input:checked')].map(c => c.value);
  const bad = !v.name ? ['name', 'اكتب اسم المجلس.'] : !v.title ? ['title', 'اكتب نوع الدرس.']
    : !/^\d{1,5}$/.test(v.house) ? ['house', 'رقم المنزل لازم يكون أرقام.'] : !v.road ? ['road', 'اكتب رقم الطريق.']
    : !/^\d{3,4}$/.test(v.block) ? ['block', 'رقم المجمع لازم يكون 3 أو 4 أرقام.']
    : v.open === 'only' && !v.nights.length ? ['open', 'حدد الليالي اللي يفتح فيها المجلس.']
    : v.instagram && !/^[\w.]{1,30}$/.test(v.instagram) ? ['instagram', 'حساب إنستغرام غير صحيح. اكتب اسم الحساب بالإنجليزي.']
    : v.map && !/^https:\/\/(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.com)\//.test(v.map) ? ['map', 'الصق رابط من خرائط قوقل يبدأ بـ https.'] : null;
  const fail = (id, t) => { $('editErr').textContent = t; $('editErr').hidden = false; $('f-' + id).focus(); };
  if (bad) return fail(...bad);
  const set = {}, same = (a, b) => JSON.stringify(a || '') === JSON.stringify(b || '');
  for (const k of [...FIELDS, 'nights']) {
    const old = editing ? editing[k] : undefined, now = v[k];
    if (Array.isArray(now) ? !same([...now].sort(), [...(old || [])].sort()) : !same(now, old)) set[k] = now;
  }
  const msg = $('f-msg').value.trim(), pics = $('f-pics').checked;
  if (!Object.keys(set).length && !msg && !pics) return fail('name', 'ما غيّرت شي للحين. عدّل حقل أو اكتب رسالة.');
  const req = { v: 1, id: editing ? editing.id : 'new', set };
  if (pics) req.pics = 1;
  const text = [editing ? `*طلب تعديل مجلس*\n${editing.title} ${editing.name}\nمنزل ${editing.house}، طريق ${editing.road}، مجمع ${editing.block}` : '*طلب إضافة مجلس*',
    Object.entries(set).map(([k, x]) => `${REQ.labels[k]}: ${REQ.show(k, x)}`).join('\n'),
    msg && `رسالة: ${msg}`, pics && 'الصور: بأرسلها في هذي المحادثة',
    (Object.keys(set).length || pics) && `للمراجعة والاعتماد:\n${SITE_URL}review.html#${REQ.pack(req)}`].filter(Boolean).join('\n\n');
  location.href = `https://wa.me/${REQUEST_WHATSAPP}?text=${encodeURIComponent(text)}`;
};
function mini(m) {
  const c = dlg.querySelector('.mini canvas'); if (!c) return;
  const go = () => VMap.paint(c, VMap.roadView(m.road, c.clientWidth, c.clientHeight), { road: m.road, pins: m.at ? [m.at] : [] });
  go(); VMap.ready().then(() => { if (c.isConnected) go(); });
}
function norm2(s) { return s.replace(/\s+/g, ' ').trim(); }
fillRoads();
draw();
route();
}

// داخل موقع الجمعية الرسمي (iframe): المتصفح يمنع المايكروفون هناك، فالتلاوة تفتح في صفحة مستقلة
if (self !== top) addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href^="quran/"]'); if (a) { a.target = '_blank'; a.rel = 'noopener'; } }, true);
