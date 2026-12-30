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
const state = { q: '', block: '', night: '' };

// 0 لا يطابق، 2 رقم مطابق تماماً، 1 مطابقة عادية
function score(it) {
  const { m } = it;
  if (state.block && m.block !== state.block) return 0;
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
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>' };

const card = m => `<a class="card" href="#${esc(m.id)}">
  <img src="${esc(m.photos[0])}" alt="" loading="lazy" width="84" height="105">
  <div><p class="t">${esc(m.title)}</p><h2>${esc(m.name)}</h2>
  <p class="when">${when(m)}${m.nights.includes(tonight()) ? '<span class="now">الليلة</span>' : ''}</p></div>
  ${plate(m)}</a>`;

function draw() {
  const hit = items.map(it => [score(it), it.m]).filter(x => x[0]);
  hit.sort((a, b) => b[0] - a[0]);
  $('list').innerHTML = hit.map(x => card(x[1])).join('');
  const n = hit.length;
  $('count').textContent = n === 0 ? '' : n === 1 ? 'مجلس واحد' : n === 2 ? 'مجلسان' : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'مجالس' : 'مجلساً'}`;
  if (n && state.night) $('count').textContent += `، ليلتها الرسمية ليلة ${state.night}. أغلب المجالس الأخرى مفتوحة طوال الشهر.`;
  $('empty').hidden = n > 0;
  $('clear').hidden = !state.q;
  for (const b of $('blocks').children) b.setAttribute('aria-pressed', b.dataset.v === state.block);
  for (const b of $('nights').children) b.setAttribute('aria-pressed', b.dataset.v === state.night);
}

// ترتيب الليالي يبدأ من ليلة السبت مثل أسبوع القرية
const blocks = [...new Set(MAJALIS.map(m => m.block))].sort();
const nights = ['السبت', ...DAYS.slice(0, 6)].filter(d => MAJALIS.some(m => m.nights.includes(d)));
$('blocks').innerHTML = `<button type="button" data-v="">الكل</button>` + blocks.map(b => `<button type="button" data-v="${esc(b)}" aria-label="مجمع ${esc(b)}">${esc(b)}</button>`).join('');
$('nights').innerHTML = `<button type="button" data-v="">كل الليالي</button>` + nights.map(d => `<button type="button" data-v="${d}">ليلة ${d}${d === tonight() ? ' <small>الليلة</small>' : ''}</button>`).join('');

function toList() {
  const y = $('tools').offsetTop;
  if (scrollY > y) scrollTo({ top: y, behavior: 'auto' });
}
$('blocks').onclick = e => { const b = e.target.closest('button'); if (b) { state.block = b.dataset.v; draw(); toList(); } };
$('nights').onclick = e => { const b = e.target.closest('button'); if (b) { state.night = b.dataset.v; draw(); } };
$('q').oninput = () => { state.q = $('q').value; draw(); toList(); };
$('q').onkeydown = e => { if (e.key === 'Enter') $('q').blur(); };
$('clear').onclick = () => { $('q').value = state.q = ''; draw(); $('q').focus(); };
$('reset').onclick = () => { $('q').value = state.q = state.block = state.night = ''; draw(); };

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
    <section class="stop"><h3>عنوان المجلس</h3>${plate(m)}${map(m)}</section>
    ${m.place ? `<section><h3>مكان الدرس</h3><p class="big">${esc(m.place)}</p></section>` : ''}
    <section><h3>الليلة الرسمية</h3><p class="when big">${when(m)}</p></section>
    ${stops ? `<section><h3>تنقّل المجلس</h3>${stops}</section>` : ''}
    ${tels ? `<section><h3>هواتف التواصل</h3>${tels}</section>` : ''}
    ${m.instagram ? `<section><h3>إنستغرام</h3><a class="big" href="https://www.instagram.com/${esc(m.instagram)}" target="_blank" rel="noopener"><bdi dir="ltr">@${esc(m.instagram)}</bdi></a></section>` : ''}
    ${m.note ? `<section><h3>تنويه</h3><p>${esc(m.note)}</p></section>` : ''}
    <div class="acts"><button class="act alt" type="button" data-share>${ic.share}<span>مشاركة المجلس</span></button></div></div>`;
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
  if (m) { sheet(m); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; document.documentElement.style.overflow = 'hidden'; }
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
draw();
route();
}
