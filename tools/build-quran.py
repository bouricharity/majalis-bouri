"""يبني quran/data.js من حزمة quran-qcf4 ويتحقق منه مقابل نص تنزيل
الاستخدام: python3 tools/build-quran.py <quran-qcf4> <ref-v6-45.json>"""
import json, os, re, sys, unicodedata
src, ref = sys.argv[1:3]
T = json.load(open(ref, encoding='utf-8'))
tz = {(a[0], a[1]): [T['dict'][i][0] for i in a[2]] for a in T['packedAyahs']}
order = [(a[0], a[1]) for a in T['packedAyahs']]
def skel(s):
    s = unicodedata.normalize('NFKD', s); s = ''.join(c for c in s if '\u0621' <= c <= '\u064a')
    return re.sub('[اأإآءؤئىويٱـ]', '', s.replace('ة', 'ه'))
pages, starts, i, pos, hit, tot, miss = [], [], 0, 0, 0, 0, []
for p in range(1, 605):
    P = json.load(open(f'{src}/pages/{p:03d}.json', encoding='utf-8')); lines = []; starts.append(None)
    for l in P['lines']:
        out = ''
        for w in l['words']:
            t, c = w['type'], w['char']
            assert len(c) == 1 and 0xE000 <= ord(c) <= 0xF8FF, (p, w)
            if t == 'surah_header': out += f'H{w["sura"]}'
            elif t == 'bismillah': out += 'B' + c
            elif t == 'quarter': out += '*' + c
            else:
                k = tuple(map(int, w['verse_key'].split(':')))
                assert k == order[i], (p, k, order[i])
                if starts[-1] is None: starts[-1] = [k[0], k[1], pos + 1]
                if t == 'word':
                    pos += 1
                    if pos > len(tz[k]): assert pos == len(tz[k]) + 1; out += '^' + c  # علامة السجدة
                    else:
                        out += c; tot += 1; a, b = skel(w['text']), skel(tz[k][pos - 1])
                        if a == b: hit += 1
                        else: miss.append((k, pos, w['text'], tz[k][pos - 1]))
                else:
                    assert pos >= len(tz[k]), (k, pos); out += '.' + c; i += 1; pos = 0
        lines.append(out)
    pages.append('|'.join(lines))
assert i == 6236 and tot == 77433
fm = json.load(open(f'{src}/font-map.json')); idx = json.load(open(f'{src}/index.json', encoding='utf-8'))
fonts = [int(re.search(r'(\d+)$', fm[str(p)] if isinstance(fm[str(p)], str) else fm[str(p)]['font'])[1]) for p in range(1, 605)]
ch = idx.get('chapters') or idx.get('surahs'); names = [c['name_arabic'] for c in ch]; assert len(names) == 114
counts = [sum(1 for a in order if a[0] == s) for s in range(1, 115)]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'quran', 'data.js')
with open(out, 'w', encoding='utf-8') as f:
    f.write('/* صفحات مصحف المدينة، من quran-qcf4 (MIT) وخطوط مجمع الملك فهد. ينبني من tools/build-quran.py */\nvar QURAN = ' + json.dumps(dict(names=names, counts=counts, fonts=fonts, starts=starts, pages=pages), ensure_ascii=False, separators=(',', ':')) + ';\n')
print('ok', os.path.getsize(out), 'skeleton match', hit, '/', tot); print(miss[:25])
