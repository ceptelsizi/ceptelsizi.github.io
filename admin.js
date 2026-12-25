/* Play Store sürümü: geliştirici takibi kapalı */
window.PLAYV = (function () { try { return !!(window.Android && Android.play && Android.play()); } catch (e) { return false; } })();
if (window.__HOST) throw 0; // büyük ekranda çerçevenin içindeki kopya çalışır
/* =========================================================
   Geliştirici (yönetici) modülü
   - Şifre yetkisi: sadece geliştiricinin imzaladığı yetki geçerli (ECDSA P-256)
   - Kullanım bilgisi: her telefon şifreli olarak (ECDH + AES-GCM) gönderir,
     sadece geliştirici açabilir.
   ========================================================= */
const ADMIN = {"sp":{"kty":"EC","crv":"P-256","x":"lepD39d3xTlfupj391P1zLLb7RzJT5lCpsQBBFB3fCo","y":"-NJ0yPKU-HhyqyTzawlS1YYYeDRyy39uQ7V3aFQV8EQ"},"dp":{"kty":"EC","crv":"P-256","x":"MMErs2y58AE7rFBs0T9JMlzR24-5rGMoFv6LLsaR3iA","y":"GsNOLCbr_olq4lPFKsCgIB1lLDgxwQR6u7jvtbxBYOw"},"salt":"Nom/vTxbaqXr8JZxmWrXpQ==","iv":"be1zbkYfbuxyDVLB","enc":"gGw5ZIUaWC5G5ZcOOhLVJ6fY294RdfjxCrqH5PSTzq26FPpHVrUTgNWJTt7IdOQyqKqQy/ua4LJ9gjYo3sn1+fkQ0sNp+3+FWjTZRydPYupBL5sFZiRwdOG29kjYZTGi/cw9IrafecxgMwVYIQ8sboiwk8kRvWe8kdefcKm0JfBlXzAMSGSvvV5QQOz9x5eCpGKuEcPywU1RTYupDt3/lxycCPYEM+qa9nnQ1O38PHVTAA77vhIwsSLQxJZ+aFADI1RDCDd1yHpkAF5GXnJhbgix046wtZfxPf4iZ2c/gA1vHVoa25zhdJDfnLEDU3AHuL3INtwo9XBiXMmYZzUHCXd3ntOHk89qQyHrlxB1t7yQBSkwlw4/oYSCNprk3F1BgcM4wG4ZwMNvmtdP7qfkJ3bNIuaQe5FB1Od0orVh1SMVEQEox/8XBVVSSay1LpGvwbaEIs/5Bi783LqVezRriW4R9yCxxRDgddWTpvDRSnARIxCqoanqb3VM+wgzi2ExvtjvPUvENnFRvHmZuZQSaWXK+f6dx73BMCNd1iFSL0R2lOFyFlkdf7ruMHxG9iT69TwAcpgXt5BFKUEZ","it":600000};
const ST_TOPIC = 'ozdtelsiz/v1/st', G_TOPIC = 'ozdtelsiz/v1/g/', OPEN_TOPIC = 'ozdtelsiz/v1/open';
const SUB = crypto.subtle, TE = new TextEncoder(), TD = new TextDecoder();
const B64 = (u) => { let s = ''; u = new Uint8Array(u); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); };
const UB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
let SPK = null;
const ADM = { on: false, sig: null, dh: null, users: {}, talk: {}, geo: {}, geoQ: [], open: false, tab: 'ozet', map: null, layer: null, sk: {} };
try { ADM.talk = JSON.parse(localStorage.getItem('tz_admtalk') || '{}'); ADM.geo = JSON.parse(localStorage.getItem('tz_admgeo') || '{}'); } catch (e) {}

/* ---------- frekans bantları ----------
   VHF 136.000–174.000 MHz, UHF 400.000–520.000 MHz serbest.
   Dışındakileri sadece geliştirici kullanır veya herkese açar. */
function bandOf(f) { f = String(f || ''); const v = +f.slice(0, 6) / 1000; return v >= 136 && v <= 174 ? 'VHF' : v >= 400 && v <= 520 ? 'UHF' : ''; }
function freqAllowed(f) { return !!bandOf(f) || ADM.on || ((S.openF || []).map(N).includes(N(f))); }
async function openListSet(list) {
  const body = JSON.stringify({ list, ts: Date.now() });
  const sig = await SUB.sign({ name: 'ECDSA', hash: 'SHA-256' }, ADM.sig, TE.encode(body));
  MQ.pub(OPEN_TOPIC, { b: body, s: B64(sig) }, true);
  S.openF = list; save();
}
async function onOpenList(m) {
  try {
    if (!SPK) SPK = await SUB.importKey('jwk', ADMIN.sp, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    if (!(await SUB.verify({ name: 'ECDSA', hash: 'SHA-256' }, SPK, UB64(m.s), TE.encode(m.b)))) return;
    const d = JSON.parse(m.b); if (!Array.isArray(d.list)) return;
    if (S.openTs && d.ts < S.openTs) return;
    S.openF = d.list.filter((x) => /^\d{6}(\d{2})?$/.test(x)).map(N); S.openTs = d.ts; save(); render();
  } catch (e) {}
}
function passAllowed() { return !!(ADM.on || (S.grant && S.grant.p === 'pass')); }

/* ---------- giriş ---------- */
async function adminUnlock(pass) {
  const base = await SUB.importKey('raw', TE.encode(pass), 'PBKDF2', false, ['deriveKey']);
  const k = await SUB.deriveKey({ name: 'PBKDF2', salt: UB64(ADMIN.salt), iterations: ADMIN.it || 600000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const priv = JSON.parse(TD.decode(await SUB.decrypt({ name: 'AES-GCM', iv: UB64(ADMIN.iv) }, k, UB64(ADMIN.enc))));
  await adminLoad(priv);
  try { localStorage.setItem('tz_admk2', JSON.stringify(priv)); localStorage.removeItem('tz_admk'); } catch (e) {}
}
async function adminLoad(priv) {
  ADM.sig = await SUB.importKey('jwk', priv.s, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  ADM.dh = await SUB.importKey('jwk', priv.d, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
  ADM.on = true; MQ.sub(ST_TOPIC);
}
async function adminRestore() { try { localStorage.removeItem('tz_admk'); const p = localStorage.getItem('tz_admk2'); if (p) await adminLoad(JSON.parse(p)); } catch (e) {} }
function adminLogout() { try { localStorage.removeItem('tz_admk2'); } catch (e) {} ADM.on = false; ADM.sig = ADM.dh = null; MQ.unsub(ST_TOPIC); closeAdmin(); }

/* ---------- yetki (imzalı) ---------- */
async function grantSet(uid, perm) {
  const body = JSON.stringify({ id: uid, p: perm, ts: Date.now() });
  const sig = await SUB.sign({ name: 'ECDSA', hash: 'SHA-256' }, ADM.sig, TE.encode(body));
  MQ.pub(G_TOPIC + uid, { b: body, s: B64(sig) }, true);
  if (ADM.users[uid]) ADM.users[uid].g = perm === 'pass' ? 1 : 0;
}
async function onGrant(m) {
  try {
    if (!SPK) SPK = await SUB.importKey('jwk', ADMIN.sp, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await SUB.verify({ name: 'ECDSA', hash: 'SHA-256' }, SPK, UB64(m.s), TE.encode(m.b));
    if (!ok) return;
    const g = JSON.parse(m.b); if (g.id !== myId) return;
    const had = passAllowed();
    S.grant = { p: g.p, ts: g.ts }; save();
    if (had !== passAllowed()) { syncSubs(); heartbeat(); flash(passAllowed() ? '✓ ' + t('a_pass') : t('f_noPerm')); }
  } catch (e) {}
}

/* ---------- şifreli kullanım bilgisi ---------- */
let EPH = null, EKEY = null;
async function statsKey() {
  if (EKEY) return EKEY;
  EPH = await SUB.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
  const pub = await SUB.importKey('jwk', ADMIN.dp, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  EKEY = await SUB.deriveKey({ name: 'ECDH', public: pub }, EPH.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const j = await SUB.exportKey('jwk', EPH.publicKey); EPH.pubj = { x: j.x, y: j.y };
  return EKEY;
}
async function sendStats() {
  try {
    if (!R.conn || window.PLAYV) return;
    const k = await statsKey(), iv = crypto.getRandomValues(new Uint8Array(12));
    const f = active(), r1 = (x) => x == null ? null : Math.round(x * 10) / 10;
    const body = { id: myId, n: S.name, f: R.entry ? null : f, pw: S.passes[f] && passAllowed() ? 1 : 0, la: r1(R.lat), lo: r1(R.lon), lg: curLang(), v: VERSION, pl: hasAndroid ? 'Android' : 'Web', tx: R.talkAcc || 0, g: passAllowed() ? 1 : 0, ppl: membersOf(f).length + 1 };
    R.talkAcc = 0;
    const c = await SUB.encrypt({ name: 'AES-GCM', iv }, k, TE.encode(JSON.stringify(body)));
    MQ.pub(ST_TOPIC, { e: EPH.pubj, iv: B64(iv), c: B64(c) });
  } catch (e) {}
}
async function admOnStats(m) {
  if (!ADM.on) return;
  try {
    const kid = m.e.x + m.e.y;
    let k = ADM.sk[kid];
    if (!k) {
      const pub = await SUB.importKey('jwk', { kty: 'EC', crv: 'P-256', x: m.e.x, y: m.e.y }, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
      k = ADM.sk[kid] = await SUB.deriveKey({ name: 'ECDH', public: pub }, ADM.dh, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    }
    const d = JSON.parse(TD.decode(await SUB.decrypt({ name: 'AES-GCM', iv: UB64(m.iv) }, k, UB64(m.c))));
    if (d.k === 'report') { admReport(d); return; }
    const prev = ADM.users[d.id];
    d.last = Date.now(); d.first = (prev && prev.first) || Date.now();
    ADM.users[d.id] = d;
    admWatch(prev, d);
    if (d.f && d.tx) { const key = d.f + (d.pw ? '*' : ''); ADM.talk[key] = (ADM.talk[key] || 0) + d.tx; try { localStorage.setItem('tz_admtalk', JSON.stringify(ADM.talk)); } catch (e) {} }
    if (d.la != null) geoLookup(d.la, d.lo);
  } catch (e) {}
}
/* Kullanıcı şikâyeti: yalnızca geliştiriciye şifreli gider (Play kuralı: şikâyet mekanizması) */
async function sendReport(target, reason) {
  try {
    const k = await statsKey(), iv = crypto.getRandomValues(new Uint8Array(12));
    const body = { k: 'report', by: myId, bn: S.name, id: target.id, n: target.n, f: active(), why: String(reason || '').slice(0, 300), t: Date.now(), v: VERSION };
    const c = await SUB.encrypt({ name: 'AES-GCM', iv }, k, TE.encode(JSON.stringify(body)));
    MQ.pub(ST_TOPIC, { e: EPH.pubj, iv: B64(iv), c: B64(c) });
    return true;
  } catch (e) { return false; }
}
function admReport(d) {
  ADM.log.unshift({ t: d.t || Date.now(), i: '🚩', h: 'ŞİKÂYET: ' + (d.n || '?') + ' (' + String(d.id).slice(0, 6) + ')', x: (d.bn || '?') + ' bildirdi · ' + admF(d.f) + ' · ' + (d.why || '-') });
  ADM.log = ADM.log.slice(0, 80);
  try { localStorage.setItem('tz_admlog', JSON.stringify(ADM.log)); } catch (e) {}
  try { if (window.Android && Android.notify) Android.notify('🚩 Şikâyet geldi', (d.n || '?') + ' · ' + (d.why || '')); } catch (e) {}
  admRender();
}
/* TEST SÜRÜMÜ: kim hangi kanala girdi bildirimi. Google Play'e çıkmadan önce kaldırılacak. */
ADM.ntf = (localStorage.getItem('tz_admntf') || '1') === '1';
try { ADM.log = JSON.parse(localStorage.getItem('tz_admlog') || '[]'); } catch (e) { ADM.log = []; }
function admNote(icon, title, text) {
  ADM.log.unshift({ t: Date.now(), i: icon, h: title, x: text }); ADM.log = ADM.log.slice(0, 80);
  try { localStorage.setItem('tz_admlog', JSON.stringify(ADM.log)); } catch (e) {}
  if (!ADM.ntf) { admRender(); return; }
  try { if (window.Android && Android.notify) Android.notify(title, text); else if (window.Notification && Notification.permission === 'granted') new Notification(title, { body: text, icon: 'icon-512.png' }); } catch (e) {}
  flash(title); admRender();
}
function admRoom(u) { return admF(u.f) + (u.pw ? ' (şifreli)' : '') + ' · ' + (u.ppl || 1) + ' kişi'; }
function admWatch(prev, d) {
  if (window.PLAYV || !ADM.on || d.id === myId || !d.f) return;
  const fresh = !prev || Date.now() - prev.last > 95000 || prev.gone;
  if (fresh) admNote('🟢', (d.n || 'Biri') + ' bağlandı', admRoom(d) + ' · ' + regionOf(d) + ' · ' + (d.pl || ''));
  else if (prev.f !== d.f) admNote('🔀', (d.n || 'Biri') + ' kanal değiştirdi', admF(prev.f) + ' → ' + admRoom(d));
}
setInterval(() => {
  if (!ADM.on) return;
  const now = Date.now();
  for (const id in ADM.users) { const u = ADM.users[id]; if (!u.gone && id !== myId && now - u.last > 95000) { u.gone = true; admNote('⚪', (u.n || 'Biri') + ' ayrıldı', 'Son kanal: ' + admF(u.f)); } }
}, 20000);
/* bölge adı (OpenStreetMap Nominatim, önbellekli) */
function geoKey(la, lo) { return la.toFixed(1) + ',' + lo.toFixed(1); }
function geoLookup(la, lo) { const k = geoKey(la, lo); if (ADM.geo[k] || ADM.geoQ.includes(k)) return; ADM.geoQ.push(k); }
setInterval(async () => {
  const k = ADM.geoQ.shift(); if (!k) return;
  const [la, lo] = k.split(',');
  try {
    const r = await fetch('https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&accept-language=tr&lat=' + la + '&lon=' + lo);
    const j = await r.json(), a = j.address || {};
    ADM.geo[k] = [a.city || a.town || a.county || a.state_district || a.state || '?', a.state || '', a.country || ''].filter(Boolean).join(', ');
    localStorage.setItem('tz_admgeo', JSON.stringify(ADM.geo));
  } catch (e) { ADM.geo[k] = k; }
}, 1300);
function regionOf(u) { return u.la == null ? 'konum yok' : (ADM.geo[geoKey(u.la, u.lo)] || 'bölge bulunuyor…'); }

/* =========================================================
   Yönetici paneli (sadece Türkçe — sadece geliştirici görür)
   ========================================================= */
function admOnline() { const now = Date.now(), out = []; for (const id in ADM.users) if (now - ADM.users[id].last < 95000) out.push(ADM.users[id]); return out; }
function openAdmin() {
  let el = document.getElementById('admPanel');
  if (!el) {
    el = document.createElement('div'); el.id = 'admPanel';
    el.innerHTML = '<div class="admTop"><b>YÖNETİCİ PANELİ</b><button data-adm="close">KAPAT</button></div><div class="admTabs"></div><div class="admBody"></div><div id="admMap"></div>';
    document.body.appendChild(el);
    el.addEventListener('click', admClick);
  }
  ADM.open = true; el.style.display = 'flex'; admRender();
}
function closeAdmin() { ADM.open = false; const el = document.getElementById('admPanel'); if (el) el.style.display = 'none'; }
function admClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  const a = b.dataset.adm, v = b.dataset.v;
  if (a === 'close') closeAdmin();
  else if (a === 'tab') { ADM.tab = v; admRender(); }
  else if (a === 'grant') { grantSet(v, 'pass').then(() => { flash('YETKİ VERİLDİ'); admRender(); }); }
  else if (a === 'revoke') { grantSet(v, 'none').then(() => { flash('YETKİ ALINDI'); admRender(); }); }
  else if (a === 'go') { closeAdmin(); join(v); }
  else if (a === 'reset') { if (confirm('Konuşma süresi istatistikleri sıfırlansın mı?')) { ADM.talk = {}; localStorage.removeItem('tz_admtalk'); admRender(); } }
  else if (a === 'fopen') {
    let x = (prompt('Herkese açılacak frekans (6 veya 8 rakam, örn. 666666 = 666.666 MHz, 66666625 = 666.66625):', '') || '').replace(/\D/g, '');
    if (x.length !== 6 && x.length !== 8) { if (x) alert('6 veya 8 rakam girmelisin.'); return; }
    x = N(x);
    if (bandOf(x)) { alert(admF(x) + ' zaten serbest bantta.'); return; }
    const list = Array.from(new Set((S.openF || []).map(N).concat([x]))); openListSet(list).then(() => { flash(admF(x) + ' HERKESE AÇILDI'); admRender(); });
  }
  else if (a === 'fclose') { const list = (S.openF || []).filter((x) => x !== v); openListSet(list).then(() => { flash(admF(v) + ' KAPATILDI'); admRender(); }); }
  else if (a === 'ntf') { ADM.ntf = !ADM.ntf; localStorage.setItem('tz_admntf', ADM.ntf ? '1' : '0'); if (ADM.ntf && !window.Android && window.Notification && Notification.permission === 'default') Notification.requestPermission(); admRender(); }
  else if (a === 'logclr') { ADM.log = []; localStorage.removeItem('tz_admlog'); admRender(); }
  else if (a === 'logout') { if (confirm('Bu telefonda yönetici çıkışı yapılsın mı?')) adminLogout(); }
}
const admEsc = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const admF = (f) => f ? f.slice(0, 3) + '.' + f.slice(3, 6) + (f.length > 6 && f.slice(6) !== '00' ? f.slice(6) : '') : '—';
const admT = (s) => s >= 3600 ? Math.floor(s / 3600) + ' sa ' + Math.floor(s % 3600 / 60) + ' dk' : s >= 60 ? Math.floor(s / 60) + ' dk ' + (s % 60) + ' sn' : s + ' sn';
function admRender() {
  if (!ADM.open) return;
  const el = document.getElementById('admPanel'); if (!el) return;
  const tabs = [['ozet', 'ÖZET'], ['odalar', 'ODALAR'], ['kisiler', 'KİŞİLER'], ['frekans', 'FREKANSLAR'], ['bolge', 'BÖLGELER'], ['harita', 'HARİTA'], ['bildirim', 'BİLDİRİMLER']];
  el.querySelector('.admTabs').innerHTML = tabs.map(([id, l]) => '<button data-adm="tab" data-v="' + id + '" class="' + (ADM.tab === id ? 'on' : '') + '">' + l + '</button>').join('');
  const on = admOnline(), body = el.querySelector('.admBody'), mapEl = document.getElementById('admMap');
  mapEl.style.display = ADM.tab === 'harita' ? 'block' : 'none'; body.style.display = ADM.tab === 'harita' ? 'none' : 'block';
  const rooms = {};
  for (const u of on) if (u.f) { const k = u.f + (u.pw ? '*' : ''); (rooms[k] = rooms[k] || []).push(u); }
  const count = (arr, fn) => { const m = {}; arr.forEach((x) => { const k = fn(x); m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const bar = (l, n, max) => '<div class="admBar"><span>' + admEsc(l) + '</span><i style="width:' + Math.max(4, n / max * 100) + '%"></i><b>' + n + '</b></div>';
  let h = '';
  if (ADM.tab === 'ozet') {
    const talkTop = Object.entries(ADM.talk).sort((a, b) => b[1] - a[1]);
    const busiest = Object.entries(rooms).sort((a, b) => b[1].length - a[1].length)[0];
    h += '<div class="admCards">' +
      '<div><small>ŞU AN AÇIK</small><b>' + on.length + '</b><small>kişi</small></div>' +
      '<div><small>AKTİF ODA</small><b>' + Object.keys(rooms).length + '</b><small>frekans</small></div>' +
      '<div><small>EN KALABALIK</small><b>' + (busiest ? admF(busiest[0].replace('*', '')) : '—') + '</b><small>' + (busiest ? busiest[1].length + ' kişi' : '') + '</small></div>' +
      '<div><small>EN ÇOK KONUŞULAN</small><b>' + (talkTop[0] ? admF(talkTop[0][0].replace('*', '')) : '—') + '</b><small>' + (talkTop[0] ? admT(talkTop[0][1]) : '') + '</small></div>' +
      '<div><small>ŞİFRE YETKİLİ</small><b>' + on.filter((u) => u.g).length + '</b><small>kişi</small></div>' +
      '<div><small>KONUŞUYOR</small><b>' + on.filter((u) => u.tx).length + '</b><small>son 30 sn</small></div></div>';
    const langs = count(on, (u) => (LANGS.find((l) => l[0] === u.lg) || [0, u.lg])[1]);
    h += '<h4>DİLLER</h4>' + (langs.map(([l, n]) => bar(l, n, langs[0][1])).join('') || '<p>Henüz veri yok.</p>');
    const plats = count(on, (u) => u.pl + ' · ' + u.v);
    h += '<h4>CİHAZ VE SÜRÜM</h4>' + (plats.map(([l, n]) => bar(l, n, plats[0][1])).join('') || '<p>Henüz veri yok.</p>');
    h += '<p class="admNote">Veriler telefonlardan 30 saniyede bir şifreli gelir. Konuşma süreleri bu panelin açık olduğu telefonda birikir.</p>';
  } else if (ADM.tab === 'odalar') {
    const keys = Array.from(new Set(Object.keys(rooms).concat(Object.keys(ADM.talk))));
    keys.sort((a, b) => ((rooms[b] || []).length - (rooms[a] || []).length) || ((ADM.talk[b] || 0) - (ADM.talk[a] || 0)));
    h += '<table><tr><th>FREKANS</th><th>KİŞİ</th><th>KONUŞMA</th><th></th></tr>' + keys.map((k) => {
      const f = k.replace('*', ''), pw = k.endsWith('*');
      return '<tr><td><b>' + admF(f) + '</b>' + (pw ? ' <em>şifreli</em>' : '') + '<br><small>' + admEsc((rooms[k] || []).map((u) => u.n).join(', ')) + '</small></td><td>' + (rooms[k] || []).length + '</td><td>' + admT(ADM.talk[k] || 0) + '</td><td>' + (pw ? '' : '<button data-adm="go" data-v="' + f + '">GİR</button>') + '</td></tr>';
    }).join('') + '</table>' + (keys.length ? '' : '<p>Şu an açık oda yok.</p>') + '<button class="admWide" data-adm="reset">KONUŞMA SÜRELERİNİ SIFIRLA</button>';
  } else if (ADM.tab === 'bildirim') {
    h += '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><button data-adm="ntf">' + (ADM.ntf ? '🔔 BİLDİRİM AÇIK' : '🔕 BİLDİRİM KAPALI') + '</button><button data-adm="logclr">TEMİZLE</button></div>';
    h += '<p><small>Biri bağlanınca, kanal değiştirince ya da ayrılınca telefonuna bildirim gelir. (Test sürümü · Play Store öncesi kaldırılacak)</small></p>';
    h += '<h3>Şu an kanallarda</h3><table>' + (Object.keys(rooms).length ? Object.keys(rooms).sort((a, b) => rooms[b].length - rooms[a].length).map((k) => '<tr><td><b>' + admF(k.replace('*', '')) + '</b>' + (k.endsWith('*') ? ' <em>şifreli</em>' : '') + '</td><td>' + rooms[k].length + ' kişi</td><td><small>' + admEsc(rooms[k].map((u) => u.n).join(', ')) + '</small></td></tr>').join('') : '<tr><td>Şu an kimse yok</td></tr>') + '</table>';
    h += '<h3>Son olaylar</h3><table>' + (ADM.log.length ? ADM.log.map((e) => '<tr><td>' + e.i + '</td><td><b>' + admEsc(e.h) + '</b><br><small>' + admEsc(e.x) + '</small></td><td><small>' + new Date(e.t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) + '</small></td></tr>').join('') : '<tr><td>Henüz olay yok</td></tr>') + '</table>';
  } else if (ADM.tab === 'kisiler') {
    const list = Object.values(ADM.users).sort((a, b) => b.last - a.last);
    h += '<table><tr><th>KİŞİ</th><th>ODA</th><th>ŞİFRE YETKİSİ</th></tr>' + list.map((u) => {
      const live = Date.now() - u.last < 95000;
      return '<tr><td><b>' + admEsc(u.n) + '</b> ' + (live ? '<em class="g">● açık</em>' : '<em>kapalı</em>') + '<br><small>' + admEsc(regionOf(u)) + ' · ' + admEsc(u.pl) + ' ' + admEsc(u.v) + ' · ' + admEsc(u.lg) + '</small></td><td>' + admF(u.f) + (u.pw ? ' <em>şifreli</em>' : '') + '</td><td>' +
        (u.g ? '<button class="red" data-adm="revoke" data-v="' + admEsc(u.id) + '">YETKİYİ AL</button>' : '<button data-adm="grant" data-v="' + admEsc(u.id) + '">YETKİ VER</button>') + '</td></tr>';
    }).join('') + '</table>' + (list.length ? '' : '<p>Henüz kimse görünmedi. Telefonlar açıldıkça listelenir.</p>');
  } else if (ADM.tab === 'frekans') {
    const open = S.openF || [];
    h += '<h4>SERBEST BANTLAR (HERKES)</h4><p>VHF <b>136.000 – 174.000</b> MHz<br>UHF <b>400.000 – 520.000</b> MHz</p>' +
      '<p class="admNote">Bunların dışındaki frekansları sen her zaman kullanabilirsin. Aşağıdan herkese de açabilirsin.</p>' +
      '<h4>HERKESE AÇTIĞIN ÖZEL FREKANSLAR</h4>' +
      (open.length ? '<table>' + open.map((f) => '<tr><td><b>' + admF(f) + '</b> MHz</td><td style="text-align:right"><button class="red" data-adm="fclose" data-v="' + f + '">KAPAT</button></td></tr>').join('') + '</table>' : '<p>Henüz açılmış özel frekans yok.</p>') +
      '<button class="admWide" data-adm="fopen">+ FREKANS AÇ</button>';
  } else if (ADM.tab === 'bolge') {
    const reg = count(on, (u) => regionOf(u));
    h += '<h4>ŞU AN HANGİ BÖLGEDE KAÇ KİŞİ</h4>' + (reg.map(([l, n]) => bar(l, n, reg[0][1])).join('') || '<p>Henüz veri yok.</p>');
    const ctry = count(on, (u) => regionOf(u).split(', ').pop());
    h += '<h4>ÜLKELER</h4>' + (ctry.map(([l, n]) => bar(l, n, ctry[0][1])).join('') || '<p>Henüz veri yok.</p>');
  }
  h += '<button class="admWide ghost" data-adm="logout">BU TELEFONDA YÖNETİCİ ÇIKIŞI</button>';
  if (ADM.tab !== 'harita') { if (body._h !== h) { body._h = h; body.innerHTML = h; } }
  else admMap(on);
}
function admMap(on) {
  if (typeof L === 'undefined') return;
  if (!ADM.map) {
    ADM.map = L.map('admMap', { zoomControl: true }).setView([39, 35], 5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(ADM.map);
    ADM.layer = L.layerGroup().addTo(ADM.map); ADM.fit = false;
  }
  ADM.map.invalidateSize(false); ADM.layer.clearLayers();
  const pts = [];
  for (const u of on) if (u.la != null) {
    pts.push([u.la, u.lo]);
    L.circleMarker([u.la, u.lo], { radius: 8, color: '#fff', weight: 2, fillColor: u.tx ? '#1e90ff' : '#ff7a1a', fillOpacity: 1 })
      .bindTooltip(admEsc(u.n) + ' · ' + admF(u.f), { permanent: true, direction: 'top', offset: [0, -8] }).addTo(ADM.layer);
  }
  if (!ADM.fit && pts.length) { ADM.map.fitBounds(pts, { padding: [40, 40], maxZoom: 11 }); ADM.fit = true; }
}
setInterval(() => { if (ADM.open) admRender(); }, 2000);

/* yönetici paneli görünümü */
(function () {
  const st = document.createElement('style');
  st.textContent = '#admPanel{position:fixed;inset:0;z-index:998;display:none;flex-direction:column;background:#0a1220;color:#dbe8ff;font-family:Inter,system-ui,sans-serif;font-size:14px}' +
  '.admTop{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;background:#14233a;border-bottom:2px solid #ff7a1a}.admTop b{letter-spacing:2px;color:#ffb020}' +
  '#admPanel button{min-height:40px;padding:0 12px;border-radius:8px;background:#4fd1ff;color:#06223d;font-weight:800;font-size:12px;letter-spacing:.5px}#admPanel button.red{background:#ff6b5e;color:#2a0000}#admPanel button.ghost{background:transparent;border:1px solid #7fa6d8;color:#7fa6d8}' +
  '.admTabs{display:flex;gap:4px;padding:8px;overflow-x:auto}.admTabs button{background:transparent!important;color:#a9c4ea!important;border:1px solid #2c4466!important;flex-shrink:0}.admTabs button.on{background:#ff7a1a!important;color:#1a0b00!important;border-color:#ff7a1a!important}' +
  '.admBody{flex:1;overflow-y:auto;padding:8px 12px 20px}#admMap{flex:1;display:none}' +
  '.admCards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.admCards div{background:#14233a;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:2px}.admCards small{color:#7fa6d8;font-size:11px;font-weight:700}.admCards b{font-size:24px;color:#4fd1ff;font-family:"Share Tech Mono",monospace}' +
  '#admPanel h4{margin:16px 0 6px;color:#ffb020;letter-spacing:1px;font-size:12px}.admBar{display:grid;grid-template-columns:40% 1fr 32px;align-items:center;gap:6px;margin:4px 0;font-size:13px}.admBar i{display:block;height:10px;border-radius:5px;background:#ff7a1a}.admBar b{text-align:right}' +
  '#admPanel table{width:100%;border-collapse:collapse}#admPanel th{text-align:left;font-size:11px;color:#7fa6d8;padding:6px 4px}#admPanel td{padding:8px 4px;border-top:1px solid #1d3150;vertical-align:middle}#admPanel td small{color:#7fa6d8}#admPanel em{font-style:normal;font-size:11px;color:#ffb020}#admPanel em.g{color:#9fe870}' +
  '.admWide{width:100%;margin-top:14px}.admNote{color:#7fa6d8;font-size:12px}';
  document.head.appendChild(st);
})();
