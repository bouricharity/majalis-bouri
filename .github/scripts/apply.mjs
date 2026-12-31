// يطبّق طلب معتمد على data.js ويحفظ الصور مصغّرة وبدون بيانات الموقع الجغرافي
import fs from 'node:fs';
import vm from 'node:vm';

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const ORDER = ['id', 'title', 'name', 'house', 'road', 'block', 'place', 'open', 'nights', 'phones', 'instagram', 'feed', 'map', 'at', 'more', 'note', 'photos', 'album'];
const text = n => v => typeof v === 'string' && v.length <= n && !/[\u0000-\u001f]/.test(v);
const RULES = {
  title: v => text(80)(v) && v, name: v => text(160)(v) && v,
  house: v => /^\d{1,5}$/.test(v), road: v => text(40)(v) && v, block: v => /^\d{3,4}$/.test(v),
  place: text(160), note: text(400),
  open: v => ['month', 'half', 'only'].includes(v),
  nights: v => Array.isArray(v) && v.length <= 7 && v.every(d => DAYS.includes(d)),
  instagram: v => v === '' || /^[\w.]{1,30}$/.test(v),
  map: v => v === '' || (text(500)(v) && /^https:\/\/(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.com)\//.test(v)),
};
const REQUIRED = ['title', 'name', 'house', 'road', 'block', 'open'];

export function py(v) { // نفس تنسيق الملف الأصلي
  if (Array.isArray(v)) return '[' + v.map(py).join(', ') + ']';
  if (v && typeof v === 'object') return '{' + Object.entries(v).map(([k, x]) => JSON.stringify(k) + ': ' + py(x)).join(', ') + '}';
  return JSON.stringify(v);
}
export const load = src => JSON.parse(vm.runInNewContext(src + ';JSON.stringify(MAJALIS)'));
export function dump(src, rows) {
  const head = src.slice(0, src.indexOf('const MAJALIS = ['));
  return head + 'const MAJALIS = [\n' + rows.map(r => '  {\n' + ORDER.filter(k => k in r).map(k => `    ${k}: ${py(r[k])}`).join(',\n') + '\n  },\n').join('') + '];\n';
}
export function parse(body) {
  const t = /طلب: `([\w-]+)`/.exec(body || '');
  if (!t) throw Error('سطر الطلب ناقص أو تغيّر.');
  let r;
  try { r = JSON.parse(Buffer.from(t[1], 'base64url').toString('utf8')); } catch { throw Error('سطر الطلب غير مقروء.'); }
  if (r.v !== 1 || typeof r.id !== 'string' || !r.set || typeof r.set !== 'object') throw Error('صيغة الطلب غير صحيحة.');
  for (const [k, v] of Object.entries(r.set)) if (!Object.hasOwn(RULES, k) || !RULES[k](v)) throw Error('قيمة غير صحيحة في الحقل: ' + k);
  return r;
}
export function apply(rows, r) {
  let m;
  if (r.id === 'new') {
    for (const k of REQUIRED) if (!(k in r.set)) throw Error('حقل ناقص: ' + k);
    m = { id: r.set.block + '-' + r.set.house, nights: [], photos: [] };
    if (rows.some(x => x.id === m.id)) throw Error('فيه مجلس بنفس المنزل والمجمع في الدليل.');
    rows.push(m);
  } else if (!(m = rows.find(x => x.id === r.id))) throw Error('المجلس غير موجود في الدليل.');
  for (const [k, v] of Object.entries(r.set)) if (v === '') delete m[k]; else m[k] = v;
  if (m.open === 'only' && !m.nights.length) throw Error('حدد الليالي اللي يفتح فيها المجلس.');
  const n = s => /^\d+$/.test(s) ? +s : 9999;
  rows.sort((a, b) => a.block - b.block || n(a.road) - n(b.road) || a.house - b.house);
  return m;
}
export const pics = body => [...new Set((body || '').match(/https:\/\/github\.com\/user-attachments\/assets\/[0-9a-f-]{36}/g) || [])];

async function main() {
  const { issue } = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const src = fs.readFileSync('data.js', 'utf8'), rows = load(src);
  const r = parse(issue.body), m = apply(rows, r), urls = pics(issue.body);
  if (urls.length > 15) throw Error('الحد 15 صورة في الطلب الواحد.');
  if (urls.length) {
    const sharp = (await import('sharp')).default;
    const base = m.id.replace('-', '_'), stamp = issue.number;
    let i = 0;
    for (const u of urls) {
      i++;
      const res = await fetch(u, { headers: { Authorization: 'Bearer ' + process.env.GH_TOKEN } });
      if (!res.ok) throw Error(`تعذّر تحميل الصورة رقم ${i}.`);
      const buf = Buffer.from(await res.arrayBuffer());
      const img = () => sharp(buf, { limitInputPixels: 1e8 }).rotate();
      if (i === 1 && r.main) {
        const f = `photos/${base}_${stamp}.webp`;
        await img().resize(480, 600, { fit: 'cover', position: 'attention' }).webp({ quality: 84 }).toFile(f);
        m.photos = [f];
      } else {
        const f = `albums/${base}/${stamp}-${i}.webp`;
        fs.mkdirSync(`albums/${base}`, { recursive: true });
        await img().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toFile(f);
        m.album = [...(m.album || []), f];
      }
    }
  }
  fs.writeFileSync('data.js', dump(src, rows));
}
if (process.env.GITHUB_EVENT_PATH) main().catch(e => {
  fs.writeFileSync('/tmp/error.txt', 'السبب: ' + e.message + '\n'); console.error(e); process.exit(1);
});
