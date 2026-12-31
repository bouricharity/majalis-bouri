/* ربط الجوال بالتلفاز: ينقل رقم الآية فقط عبر وسيط MQTT عام، والصوت ما يطلع من الجوال.
   يتصل بأكثر من وسيط في نفس الوقت، فإذا تعطل واحد يكمل الثاني */
var Link = (function () {
  var BROKERS = window.QURAN_BROKERS || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  var enc = new TextEncoder(), dec = new TextDecoder();
  function str(s) { var b = enc.encode(s); return [b.length >> 8, b.length & 255].concat(Array.from(b)); }
  function packet(type, body) {
    var n = body.length, len = [];
    do { var d = n % 128; n = Math.floor(n / 128); len.push(n ? d | 128 : d); } while (n);
    return new Uint8Array([type].concat(len, body));
  }
  function client(url, sub, onMsg, onState) {
    var ws, ping, retry = 1000, dead = false, up = false, buf = [];
    function open() {
      if (dead) return;
      try { ws = new WebSocket(url, 'mqtt'); } catch (e) { return again(); }
      ws.binaryType = 'arraybuffer'; buf = [];
      var guard = setTimeout(function () { try { ws.close(); } catch (e) {} }, 9000);
      ws.onopen = function () { ws.send(packet(0x10, str('MQTT').concat([4, 2, 0, 40], str('mb' + Math.random().toString(36).slice(2, 14))))); };
      ws.onmessage = function (e) {
        buf = buf.concat(Array.from(new Uint8Array(e.data)));
        for (;;) {
          var i = 1, mul = 1, len = 0, b;
          do { if (i >= buf.length) return; b = buf[i++]; len += (b & 127) * mul; mul *= 128; } while (b & 128 && i < 5);
          if (len > 4096) { ws.close(); return; }
          if (buf.length < i + len) return;
          var type = buf[0] >> 4, body = buf.slice(i, i + len); buf = buf.slice(i + len);
          if (type === 2) {
            if (body[1] !== 0) { ws.close(); return; }
            clearTimeout(guard); up = true; retry = 1000; ws.send(packet(0x82, [0, 1].concat(str(sub), [0])));
            ping = setInterval(function () { if (ws.readyState === 1) ws.send(new Uint8Array([0xC0, 0])); }, 20000); onState();
          } else if (type === 3) {
            var tl = body[0] * 256 + body[1];
            try { onMsg(JSON.parse(dec.decode(new Uint8Array(body.slice(2 + tl))))); } catch (err) {}
          }
        }
      };
      ws.onclose = function () { clearTimeout(guard); clearInterval(ping); up = false; onState(); again(); };
      ws.onerror = function () {};
    }
    function again() { if (!dead) { setTimeout(open, retry); retry = Math.min(retry * 1.7, 20000); } }
    open();
    return { up: function () { return up; }, send: function (t, m) { if (up && ws.readyState === 1) ws.send(packet(0x30, str(t).concat(Array.from(enc.encode(JSON.stringify(m)))))); },
      close: function () { dead = true; clearInterval(ping); try { ws.close(); } catch (e) {} } };
  }
  // طريق ثاني على المنفذ 443: اتصال مباشر بين الجهازين، ينفع إذا الشبكة تمنع منافذ MQTT
  function direct(room, role, onMsg, onState) {
    var P = window.Peer, opt = window.QURAN_PEER, tvId = 'majalis-bouri-q-' + room, peer = null, conns = [], dead = false, open = false, t;
    if (!P || !window.RTCPeerConnection) return null;
    function live() { return conns.some(function (c) { return c.open; }); }
    function add(c) {
      conns.push(c);
      c.on('open', onState); c.on('data', function (d) { if (typeof d === 'string' && d.length < 300) try { onMsg(JSON.parse(d)); } catch (e) {} });
      c.on('close', drop); c.on('error', drop);
      function drop() { conns = conns.filter(function (x) { return x !== c; }); onState(); }
    }
    function dial() { if (role === 'mic' && open && !live()) { conns.forEach(function (c) { try { c.close(); } catch (e) {} }); conns = []; var c = peer.connect(tvId, { serialization: 'raw' }); if (c) add(c); } }
    function start() {
      if (dead) return;
      open = false; try { peer = role === 'tv' ? new P(tvId, opt) : new P(opt); } catch (e) { return; }
      var me = peer;
      peer.on('open', function () { open = true; onState(); dial(); });
      peer.on('connection', function (c) { if (role === 'tv' && conns.length < 4) add(c); });
      peer.on('disconnected', function () { if (me !== peer) return; open = false; onState(); if (!dead && !me.destroyed) setTimeout(function () { try { if (me === peer && !me.destroyed) me.reconnect(); } catch (e) {} }, 3000); });
      peer.on('error', function (e) { if (me !== peer || e.type === 'peer-unavailable') return; if (me.destroyed || e.type === 'unavailable-id') { open = false; onState(); try { me.destroy(); } catch (x) {} setTimeout(start, 5000); } });
    }
    start(); t = setInterval(dial, 7000);
    return { up: function () { return role === 'tv' ? open || live() : live(); }, send: function (x, m) { var s = JSON.stringify(m); conns.forEach(function (c) { if (c.open) try { c.send(s); } catch (e) {} }); },
      close: function () { dead = true; clearInterval(t); try { peer.destroy(); } catch (e) {} } };
  }
  var ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  function code() { var a = new Uint8Array(8), s = ''; crypto.getRandomValues(a); for (var i = 0; i < 8; i++) s += ABC[a[i] % ABC.length]; return s; }
  function clean(s) { s = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^[A-Z0-9]{8}$/.test(s) ? s : ''; }
  // role: tv أو mic
  function join(room, role, onMsg, onState) {
    var base = 'majalis-bouri/quran/' + room + '/', out = base + (role === 'mic' ? 'm' : 't'), inn = base + (role === 'mic' ? 't' : 'm');
    var me = Math.random().toString(36).slice(2, 10), seq = 0, seen = {}, list;
    function got(m) {
      if (!m || typeof m.i !== 'string' || typeof m.n !== 'number') return;
      if (seen[m.i] >= m.n) return;
      seen[m.i] = m.n; onMsg(m);
    }
    function state() { if (list) onState(list.some(function (c) { return c.up(); })); }
    list = BROKERS.map(function (u) { return client(u, inn, got, state); });
    var d = direct(room, role, got, state); if (d) list.push(d);
    return { send: function (m) { m.i = me; m.n = ++seq; list.forEach(function (c) { c.send(out, m); }); }, close: function () { list.forEach(function (c) { c.close(); }); } };
  }
  return { join: join, code: code, clean: clean };
})();
