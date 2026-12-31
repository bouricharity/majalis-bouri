/* محرّك رسم الخريطة: يستخدمه الدليل وصفحة الخريطة وصور المشاركة */
const VMap = (() => {
  const C = { blue: '#0289BA', blue7: '#006E96', ink: '#163A4A', muted: '#4E6B78', sky3: '#A8D8E8', sky1: '#D3EAF1', mist: '#EEF6F8', white: '#fff' };
  const FONT = 'Tajawal,"IBM Plex Sans Arabic","Segoe UI",sans-serif';
  const by = {};
  for (const r of MAP.roads) if (r.r) (by[r.r] ??= []).push(r);
  const has = road => !!by[road];
  const title = road => by[road] ? by[road][0].n : 'طريق ' + road;
  const lines = road => (by[road] || []).flatMap(r => r.p);
  function box(road, pad = 0) {
    let a = [1e9, 1e9, -1e9, -1e9];
    for (const p of lines(road)) for (let i = 0; i < p.length; i += 2) a = [Math.min(a[0], p[i]), Math.min(a[1], p[i + 1]), Math.max(a[2], p[i]), Math.max(a[3], p[i + 1])];
    return [a[0] - pad, a[1] - pad, a[2] + pad, a[3] + pad];
  }
  // s = بكسل لكل متر
  const fit = (b, w, h, max = 3) => ({ x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, s: Math.min(w / (b[2] - b[0]), h / (b[3] - b[1]), max) });
  const roadView = (road, w, h) => {
    const b = box(road), v = fit([b[0] - 45, b[1] - 45, b[2] + 45, b[3] + 45], w, h, Math.min(w, h) / 330);
    return v;
  };
  const point = at => at && [(at[1] - MAP.geo[1]) * MAP.geo[3], (MAP.geo[0] - at[0]) * MAP.geo[2]];

  function draw(ctx, w, h, v, o = {}) {
    const u = o.unit || 1, X = x => (x - v.x) * v.s + w / 2, Y = y => (y - v.y) * v.s + h / 2;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    ctx.fillStyle = C.mist; ctx.fillRect(0, 0, w, h);
    ctx.lineCap = ctx.lineJoin = 'round';
    const width = k => Math.max([1.5, 2.5, 4.5, 6][k] * u, [4, 7, 11, 13][k] * v.s);
    const path = r => { ctx.beginPath(); for (const p of r.p) { ctx.moveTo(X(p[0]), Y(p[1])); for (let i = 2; i < p.length; i += 2) ctx.lineTo(X(p[i]), Y(p[i + 1])); } };
    const live = r => o.active && r.r && o.active.has(r.r);
    for (const r of MAP.roads) { path(r); ctx.lineWidth = width(r.k) + 2 * u; ctx.strokeStyle = r.k > 1 ? C.sky3 : '#C9DFE7'; ctx.stroke(); }
    for (const r of MAP.roads) { path(r); ctx.lineWidth = width(r.k); ctx.strokeStyle = r.k > 2 ? C.sky1 : C.white; ctx.stroke(); }
    for (const r of MAP.roads) if (live(r) && r.r !== o.road) { path(r); ctx.lineWidth = Math.max(width(r.k) * .62, 2.4 * u); ctx.strokeStyle = o.road ? C.sky3 : C.blue; ctx.stroke(); }
    if (o.road) for (const r of by[o.road] || []) {
      path(r); ctx.lineWidth = Math.max(width(r.k), 7 * u) + 5 * u; ctx.strokeStyle = C.white; ctx.stroke();
      ctx.lineWidth = Math.max(width(r.k), 7 * u); ctx.strokeStyle = C.blue7; ctx.stroke();
    }
    // التسميات: الأهم أولاً، ومن دون تداخل
    const taken = o.reserve ? [o.reserve] : [], free = b => b[0] > 2 && b[1] > 2 && b[2] < w - 2 && b[3] < h - 2 && !taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
    const label = (r, size, color, halo, weight, force) => {
      ctx.font = `${weight} ${size}px ${FONT}`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const t = r.r && !r.n.startsWith('شارع') ? r.r : r.n, tw = ctx.measureText(t).width;
      const segs = [];
      for (const p of r.p) for (let i = 2; i < p.length; i += 2) {
        const ax = X(p[i - 2]), ay = Y(p[i - 1]), bx = X(p[i]), by2 = Y(p[i + 1]), L = Math.hypot(bx - ax, by2 - ay);
        if (L >= tw * (force ? .5 : 1.05)) segs.push([L, ax, ay, bx, by2]);
      }
      segs.sort((a, b) => b[0] - a[0]);
      for (const [, ax, ay, bx, by2] of segs.slice(0, 6)) for (const f of [.5, .3, .7, .15, .85]) {
        const x = ax + (bx - ax) * f, y = ay + (by2 - ay) * f;
        let a = Math.atan2(by2 - ay, bx - ax); if (a > Math.PI / 2) a -= Math.PI; if (a <= -Math.PI / 2) a += Math.PI;
        const hw = Math.abs(Math.cos(a)) * tw / 2 + Math.abs(Math.sin(a)) * size / 2 + 2 * u, hh = Math.abs(Math.sin(a)) * tw / 2 + Math.abs(Math.cos(a)) * size / 2 + 2 * u, b = [x - hw, y - hh, x + hw, y + hh];
        if (!free(b)) continue;
        taken.push(b); ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        ctx.lineWidth = 4 * u; ctx.strokeStyle = halo; ctx.strokeText(t, 0, size * .08); ctx.fillStyle = color; ctx.fillText(t, 0, size * .08); ctx.restore(); return true;
      }
    };
    if (o.road) {
      const rs = by[o.road] || [], t = title(o.road), size = 17 * u;
      ctx.font = `800 ${size}px ${FONT}`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(t).width + 24 * u, th = 32 * u;
      let best = null;
      for (const r of rs) for (const p of r.p) for (let i = 2; i < p.length; i += 2) {
        const L = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]), mx = X((p[i] + p[i - 2]) / 2), my = Y((p[i + 1] + p[i - 1]) / 2);
        if (mx > tw / 2 && mx < w - tw / 2 && my > th && my < h - th && (!best || L > best[0])) best = [L, mx, my];
      }
      if (best) {
        const [, x, y] = best; taken.push([x - tw / 2 - 3, y - th / 2 - 3, x + tw / 2 + 3, y + th / 2 + 3]);
        ctx.fillStyle = C.blue7; ctx.beginPath(); ctx.roundRect(x - tw / 2, y - th / 2, tw, th, th / 2); ctx.fill();
        ctx.lineWidth = 2.5 * u; ctx.strokeStyle = C.white; ctx.stroke(); ctx.fillStyle = C.white; ctx.fillText(t, x, y + size * .1);
      }
    }
    if (o.road) for (const p of lines(o.road)) for (let i = 2; i < p.length; i += 2) { // التسميات ما تغطي الطريق المختار
      const ax = X(p[i - 2]), ay = Y(p[i - 1]), dx = X(p[i]) - ax, dy = Y(p[i + 1]) - ay, n = Math.ceil(Math.hypot(dx, dy) / (8 * u)), q = 5 * u;
      if (n < 2000) for (let j = 0; j <= n; j++) taken.push([ax + dx * j / n - q, ay + dy * j / n - q, ax + dx * j / n + q, ay + dy * j / n + q]);
    }
    for (const at of o.pins || []) {
      const p = point(at); if (!p) continue;
      const x = X(p[0]), y = Y(p[1]), q = 9 * u; taken.push([x - q, y - q * 3, x + q, y]);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x - q * .4, y - q, x - q, y - q * 1.2, x - q, y - q * 2); ctx.arc(x, y - q * 2, q, Math.PI, 0); ctx.bezierCurveTo(x + q, y - q * 1.2, x + q * .4, y - q, x, y);
      ctx.fillStyle = C.ink; ctx.fill(); ctx.lineWidth = 2 * u; ctx.strokeStyle = C.white; ctx.stroke(); ctx.beginPath(); ctx.arc(x, y - q * 2, q * .38, 0, 7); ctx.fillStyle = C.white; ctx.fill();
    }
    const big = MAP.roads.filter(r => r.k > 1 && r.n && r.r !== o.road), act = MAP.roads.filter(r => live(r) && r.k < 2 && r.r !== o.road);
    for (const r of big) label(r, 13 * u, live(r) && !o.road ? C.blue7 : C.muted, r.k > 2 ? C.sky1 : C.white, 800);
    for (const r of act) label(r, 13 * u, C.blue7, C.white, 800);
    for (const m of MAP.places) {
      const x = X(m.x), y = Y(m.y), q = 8 * u;
      if (x < 0 || y < 0 || x > w || y > h || !free([x - q, y - q, x + q, y + q])) continue;
      taken.push([x - q, y - q, x + q, y + q]);
      ctx.beginPath(); ctx.arc(x, y, q, 0, 7); ctx.fillStyle = C.blue; ctx.fill(); ctx.lineWidth = 1.5 * u; ctx.strokeStyle = C.white; ctx.stroke();
      ctx.fillStyle = C.white; ctx.beginPath();
      if (m.t === 'mosque') { ctx.arc(x, y, q * .55, .6, 5.7); ctx.arc(x + q * .24, y, q * .42, 5.4, .9, true); } else ctx.rect(x - q * .42, y - q * .42, q * .84, q * .84);
      ctx.fill();
      const size = 12 * u; ctx.font = `500 ${size}px ${FONT}`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(m.n).width;
      for (const [lx, ly] of [[x, y + q + size * .75], [x, y - q - size * .75], [x + q + tw / 2 + 4 * u, y], [x - q - tw / 2 - 4 * u, y]]) {
        const b = [lx - tw / 2 - 2, ly - size * .6, lx + tw / 2 + 2, ly + size * .6];
        if (v.s * 1 < .42 * u || !free(b)) continue;
        taken.push(b); ctx.lineWidth = 3.5 * u; ctx.strokeStyle = C.mist; ctx.strokeText(m.n, lx, ly + 1); ctx.fillStyle = C.ink; ctx.fillText(m.n, lx, ly + 1); break;
      }
    }
    for (const r of MAP.roads) if (r.r && r.k < 2 && !live(r) && r.r !== o.road) label(r, 12 * u, C.muted, C.white, 500);
    ctx.restore();
  }
  function paint(canvas, v, o) {
    const w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(devicePixelRatio || 1, 3);
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
    const ctx = canvas.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0); draw(ctx, w, h, v, { reserve: [w - 150, h - 38, w, h], ...o });
  }
  // أقرب طريق للنقطة، من الطرق اللي فيها مجالس
  function near(x, y, limit, set) {
    let best = [limit, null];
    for (const r of MAP.roads) if (r.r && set.has(r.r)) for (const p of r.p) for (let i = 2; i < p.length; i += 2) {
      const ax = p[i - 2], ay = p[i - 1], dx = p[i] - ax, dy = p[i + 1] - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
      const d = Math.hypot(x - ax - t * dx, y - ay - t * dy); if (d < best[0]) best = [d, r.r];
    }
    return best[1];
  }
  const ready = () => Promise.all(['500 20px Tajawal', '800 20px Tajawal'].flatMap(f => [document.fonts.load(f, 'طريق'), document.fonts.load(f, '5443')])).catch(() => {});
  const plural = n => n === 1 ? 'مجلس واحد' : n === 2 ? 'مجلسان' : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'مجالس' : 'مجلساً'}`;

  // صورة مشاركة 1080×1350 للطريق
  async function poster(road, list) {
    await ready();
    const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
    const c = cv.getContext('2d'), logo = new Image(); logo.src = 'assets/logo.png'; await logo.decode();
    c.fillStyle = C.sky1; c.fillRect(0, 0, 1080, 1350);
    c.direction = 'rtl'; c.textBaseline = 'middle';
    c.drawImage(logo, 540 - 116, 44, 232, 232 * logo.height / logo.width);
    c.textAlign = 'center'; c.fillStyle = C.ink; c.font = `800 88px ${FONT}`; c.fillText(title(road), 540, 212);
    const blocks = [...new Set(list.map(m => m.block))];
    c.font = `500 34px ${FONT}`; c.fillStyle = C.muted; c.fillText(`مجمع ${blocks.join('، ')}  |  ${plural(list.length)}`, 540, 284);
    const two = list.length > 5, cols = two ? 2 : 1, gap = 16, colW = (936 - gap * (cols - 1)) / cols, rows = Math.ceil(list.length / cols), rowH = two ? 78 : 88;
    const listH = rows * rowH + (rows - 1) * 12, top = 326, foot = 1350 - 84, mapH = foot - 24 - listH - 24 - top;
    const mc = document.createElement('canvas'); mc.width = 936; mc.height = mapH;
    draw(mc.getContext('2d'), 936, mapH, roadView(road, 936, mapH), { road, unit: 1.75, reserve: [0, mapH - 50, 300, mapH], pins: list.map(m => m.at).filter(Boolean) });
    c.save(); c.beginPath(); c.roundRect(72, top, 936, mapH, 32); c.clip(); c.drawImage(mc, 72, top); c.restore();
    c.lineWidth = 4; c.strokeStyle = C.white; c.beginPath(); c.roundRect(72, top, 936, mapH, 32); c.stroke();
    c.font = `500 17px ${FONT}`; c.textAlign = 'left'; c.direction = 'ltr'; const cr = '© OpenStreetMap contributors', cw = c.measureText(cr).width;
    c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.roundRect(84, top + mapH - 42, cw + 20, 30, 15); c.fill(); c.fillStyle = C.muted; c.fillText(cr, 94, top + mapH - 26);
    c.direction = 'rtl';
    list.forEach((m, i) => {
      const col = Math.floor(i / rows), y = top + mapH + 24 + (i % rows) * (rowH + 12), x = 1008 - col * (colW + gap), hw = 104;
      c.fillStyle = C.white; c.beginPath(); c.roundRect(x - colW, y, colW, rowH, 18); c.fill();
      c.fillStyle = C.blue7; c.beginPath(); c.roundRect(x - hw, y, hw, rowH, 18); c.fill();
      c.textAlign = 'center'; c.fillStyle = C.white; c.font = `500 18px ${FONT}`; c.fillText('منزل', x - hw / 2, y + rowH / 2 - 17); c.font = `800 32px ${FONT}`; c.fillText(m.house, x - hw / 2, y + rowH / 2 + 15);
      let size = two ? 25 : 31; const max = colW - hw - 36, full = m.name;
      let ln; for (;;) {
        c.font = `800 ${size}px ${FONT}`; ln = ['']; for (const wd of full.split(' ')) { const t = (ln.at(-1) + ' ' + wd).trim(); if (c.measureText(t).width <= max) ln[ln.length - 1] = t; else ln.push(wd); }
        if (ln.length <= 2 || size < 18) break; size--;
      }
      c.textAlign = 'right'; c.fillStyle = C.ink; ln.forEach((t, j) => c.fillText(t, x - hw - 18, y + rowH / 2 + 3 + (j - (ln.length - 1) / 2) * size * 1.2));
    });
    c.textAlign = 'center'; c.fillStyle = C.ink; c.font = `800 26px ${FONT}`; c.fillText('دليل مجالس بوري', 540, foot + 14);
    c.font = `500 23px ${FONT}`; c.direction = 'ltr'; c.fillStyle = C.muted; c.fillText('bouricharity.github.io/majalis-bouri', 540, foot + 48);
    return new Promise(r => cv.toBlob(r, 'image/png'));
  }
  return { has, title, box, fit, roadView, draw, paint, near, ready, plural, poster };
})();
