/* طلبات التعديل: رقم الواتساب اللي توصل عليه الطلبات، والأدوات المشتركة بين الدليل وصفحة المراجعة */
const REQUEST_WHATSAPP = '97338023857';
const SITE_URL = 'https://bouricharity.github.io/majalis-bouri/';
const REPO_URL = 'https://github.com/bouricharity/majalis-bouri';

const REQ = {
  labels: { title: 'نوع الدرس', name: 'الاسم', house: 'المنزل', road: 'الطريق', block: 'المجمع', place: 'مكان الدرس',
    open: 'أيام الفتح', nights: 'الليلة الرسمية', instagram: 'إنستغرام', map: 'رابط الموقع', note: 'تنويه' },
  opens: { month: 'مفتوح طوال الشهر', half: 'النصف الأول من رمضان', only: 'الليالي المحددة فقط' },
  show(k, v) {
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return 'بدون';
    if (k === 'open') return this.opens[v] || v;
    if (k === 'nights') return v.map(d => 'ليلة ' + d).join('، ');
    return String(v);
  },
  insta: s => s.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, ''),
  pack(o) {
    let s = '';
    for (const b of new TextEncoder().encode(JSON.stringify(o))) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  unpack(t) {
    const s = atob(t.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(s, c => c.charCodeAt(0))));
  }
};
