"""يحوّل ملف map.osm من OpenStreetMap إلى map-data.js
الاستخدام: python3 tools/build-map.py map.osm"""
import sys, re, json, math, os
import xml.etree.ElementTree as ET

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
root = ET.parse(sys.argv[1]).getroot()
nodes = {n.get('id'): (float(n.get('lat')), float(n.get('lon'))) for n in root.iter('node')}
tags = lambda e: {t.get('k'): t.get('v') for t in e.findall('tag')}
used = set(re.findall(r'road"?: "(\d+)"', open(os.path.join(HERE, 'data.js'), encoding='utf-8').read()))
LAT0, LON0 = 26.1500, 50.4990
KX, KY = 111320 * math.cos(math.radians(LAT0)), 110800
xy = lambda p: ((p[1] - LON0) * KX, (LAT0 - p[0]) * KY)

KIND = {**dict.fromkeys(['motorway', 'trunk', 'primary', 'motorway_link', 'primary_link', 'trunk_link'], 3), **dict.fromkeys(['secondary', 'tertiary', 'secondary_link', 'tertiary_link'], 2),
        **dict.fromkeys(['residential', 'unclassified', 'living_street'], 1), 'service': 0}
ways = []
for w in root.iter('way'):
    t = tags(w)
    if t.get('highway') not in KIND: continue
    p = [xy(nodes[n.get('ref')]) for n in w.findall('nd') if n.get('ref') in nodes]
    if len(p) > 1: ways.append((KIND[t['highway']], t.get('name', ''), p))
num = lambda s: (re.match(r'(?:طريق|شارع) (\d+)$', s) or [None, ''])[1]
pts = [q for k, n, p in ways if num(n) in used and (len(num(n)) == 4 or n.startswith('شارع')) and num(n)[:2] in ('52', '54', '56', '58') for q in p]
M = 260
x0, x1 = min(p[0] for p in pts) - M, max(p[0] for p in pts) + M
y0, y1 = min(p[1] for p in pts) - M, max(p[1] for p in pts) + M

def simp(p, e=0.8):
    if len(p) < 3: return p
    (ax, ay), (bx, by) = p[0], p[-1]; L = math.hypot(bx - ax, by - ay); best = (0, 0)
    for i in range(1, len(p) - 1):
        d = abs((by - ay) * p[i][0] - (bx - ax) * p[i][1] + bx * ay - by * ax) / L if L else math.hypot(p[i][0] - ax, p[i][1] - ay)
        best = max(best, (d, i))
    return [p[0], p[-1]] if best[0] < e else simp(p[:best[1] + 1], e)[:-1] + simp(p[best[1]:], e)
def runs(p):  # يقص الشارع على حدود الخريطة
    out, cur = [], []
    ins = lambda q: x0 <= q[0] <= x1 and y0 <= q[1] <= y1
    for i, q in enumerate(p):
        near = ins(q) or (i and ins(p[i - 1])) or (i + 1 < len(p) and ins(p[i + 1]))
        if near: cur.append(q)
        elif cur: out.append(cur); cur = []
    return [r for r in out + [cur] if len(r) > 1]

groups = {}
for k, n, p in ways:
    for r in runs(p): groups.setdefault((k, n), []).append(r)
def join(ls):  # يوصل القطع المتتابعة
    ls = [list(l) for l in ls]; hit = True
    while hit:
        hit = False
        for i in range(len(ls)):
            for j in range(len(ls)):
                if i != j and ls[i][-1] == ls[j][0]: ls[i] += ls[j][1:]; del ls[j]; hit = True; break
            if hit: break
    return ls
roads = []
for (k, n), ls in sorted(groups.items(), key=lambda g: (g[0][0], g[0][1])):
    if n: ls = join(ls)
    r = {'k': k, 'p': [[c for q in simp(l) for c in (round(q[0] - x0), round(q[1] - y0))] for l in ls]}
    if n: r['n'] = n
    if num(n): r['r'] = num(n)
    roads.append(r)
places, seen = [], set()
for e in list(root.iter('node')) + list(root.iter('way')):
    t = tags(e); a = t.get('amenity')
    if a not in ('place_of_worship', 'school'): continue
    n = re.sub(r'\s*[A-Za-z(][A-Za-z ()]*$', '', t.get('name', '')).strip() if re.search('[\u0600-\u06ff]', t.get('name', '')) else {'Imam Al Sajad mosque': 'مسجد الإمام السجاد'}.get(t.get('name'), '')
    ps = [xy((float(e.get('lat')), float(e.get('lon'))))] if e.tag == 'node' else [xy(nodes[q.get('ref')]) for q in e.findall('nd') if q.get('ref') in nodes]
    n = n.replace('الأمام', 'الإمام').replace('الأبتدائية', 'الابتدائية')
    if not n or not ps: continue
    x, y = sum(p[0] for p in ps) / len(ps), sum(p[1] for p in ps) / len(ps)
    if x0 < x < x1 and y0 < y < y1 and n not in seen:
        seen.add(n); places.append({'n': n, 'x': round(x - x0), 'y': round(y - y0), 't': 'school' if a == 'school' else 'mosque'})
out = {'w': round(x1 - x0), 'h': round(y1 - y0), 'geo': [LAT0 - y0 / KY, LON0 + x0 / KX, KY, KX], 'places': places, 'roads': roads}
with open(os.path.join(HERE, 'map-data.js'), 'w', encoding='utf-8') as f:
    f.write('/* شوارع بوري من OpenStreetMap، رخصة ODbL: https://www.openstreetmap.org/copyright\n   ينبني من tools/build-map.py */\nconst MAP = ' + json.dumps({k: v for k, v in out.items() if k != 'roads'}, ensure_ascii=False)[:-1] + ', "roads": [\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in roads) + '\n]};\n')
have = {r.get('r') for r in roads}
print(out['w'], out['h'], len(roads), 'roads; missing:', sorted(used - have)); print([p['n'] for p in places])
