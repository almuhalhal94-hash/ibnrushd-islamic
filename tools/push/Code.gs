// مُرسل إشعارات موقع قسم التربية الإسلامية — Google Apps Script (نفس طريقة حارس تطبيق التأمين).
// كل 5 دقايق (6:00ص–9:30م بتوقيت البحرين): يقرأ ann.json وdata/rudud.json من الموقع المنشور،
// وأي إعلان جديد يرسله لكل الأجهزة المسجّلة، وأي رد جديد يرسله لجهاز ولي الأمر صاحب الرد فقط (بالبصمة f).
// يرسل FCM v1 ويقرأ Firestore (qism-islami-ibnrushd/push) بصلاحية حساب قوقل نفسه (بدون ملف مفتاح).
// الدوال اللي تشغّلها بيدك من المحرر بالترتيب: checkAccess ← testPush ← setupTrigger (وstopTrigger للإيقاف).

const PROJECT = 'qism-islami-ibnrushd';
const SITE = 'https://almuhalhal94-hash.github.io/ibnrushd-islamic/';
const WIN_FROM = 6 * 60, WIN_TO = 21 * 60 + 30;   // برا هالوقت ما يرسل؛ اللي ينضاف بالليل يطلع الصبح
const MAX_ANN = 2;                                // أكثر شي إعلانين بالتشغيلة (الباقي يتسجّل بدون إرسال)
const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

const P = () => PropertiesService.getScriptProperties();
const bh = () => { const d = new Date(), f = s => Utilities.formatDate(d, 'Asia/Bahrain', s); return { hm: Number(f('H')) * 60 + Number(f('m')), t: f('HH:mm:ss') }; };
const log = (...a) => console.log(bh().t, ...a);
const hdr = () => ({ Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': PROJECT });
const getJ = k => { try { return JSON.parse(P().getProperty(k) || 'null'); } catch (e) { return null; } };

function dec(v) {
  if (!v) return null;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('stringValue' in v) return v.stringValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
  return null;
}
const docOf = d => { const o = { id: d.name.split('/').pop() }; const f = d.fields || {}; for (const k in f) o[k] = dec(f[k]); return o; };

function allDevices() {
  const out = []; let tok = '';
  do {
    const r = UrlFetchApp.fetch(DOCS + '/push?pageSize=300' + (tok ? '&pageToken=' + encodeURIComponent(tok) : ''), { headers: hdr(), muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('list push ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 300));
    const j = JSON.parse(r.getContentText()); (j.documents || []).forEach(d => out.push(docOf(d))); tok = j.nextPageToken || '';
  } while (tok);
  return out;
}
function devicesOf(f) {
  const r = UrlFetchApp.fetch(DOCS + ':runQuery', { method: 'post', contentType: 'application/json', headers: hdr(), muteHttpExceptions: true,
    payload: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'push' }], where: { fieldFilter: { field: { fieldPath: 'f' }, op: 'ARRAY_CONTAINS', value: { stringValue: f } } } } }) });
  if (r.getResponseCode() !== 200) throw new Error('query push ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText()).filter(x => x.document).map(x => docOf(x.document));
}

// n = {title, body, go, id, tag, kind} → يرسل لكل جهاز، ويحذف الأجهزة الميتة. يرجّع عدد اللي وصلهم
function send(n, devs) {
  const seen = {}, list = devs.filter(d => d.t && !seen[d.t] && (seen[d.t] = 1));
  let ok = 0;
  for (let i = 0; i < list.length; i += 100) {
    const part = list.slice(i, i + 100);
    const data = { title: n.title, body: n.body || '', go: n.go || '', id: n.id || '', tag: n.tag || '', kind: n.kind || 'ann' };
    const res = UrlFetchApp.fetchAll(part.map(d => ({ url: `https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, method: 'post', contentType: 'application/json', headers: hdr(), muteHttpExceptions: true,
      payload: JSON.stringify({ message: { token: d.t, webpush: { headers: { Urgency: 'high', TTL: '86400' }, data } } }) })));
    res.forEach((r, k) => {
      if (r.getResponseCode() === 200) { ok++; return; }
      const body = r.getContentText(); let st = '', code = '';
      try { const e = JSON.parse(body).error; st = e.status; (e.details || []).forEach(x => { if (x.errorCode) code = x.errorCode; }); } catch (e) { }
      if (code === 'UNREGISTERED' || st === 'NOT_FOUND' || (code === 'INVALID_ARGUMENT' && /registration token/i.test(body))) {
        UrlFetchApp.fetch(DOCS + '/push/' + part[k].id, { method: 'delete', headers: hdr(), muteHttpExceptions: true }); log('جهاز ميت انحذف', part[k].id);
      } else log('فشل إرسال', r.getResponseCode(), code || st, body.slice(0, 160));
    });
  }
  log('→', n.title, `(${ok}/${list.length})`);
  return ok;
}

function fetchJ(path) {
  const r = UrlFetchApp.fetch(SITE + path + '?t=' + Date.now(), { muteHttpExceptions: true, headers: { 'Cache-Control': 'no-cache' } });
  if (r.getResponseCode() !== 200) throw new Error(path + ' ' + r.getResponseCode());
  return JSON.parse(r.getContentText());
}

function run(force) {
  const props = P(), set = {};
  // الإعلانات
  const A = fetchJ('ann.json').filter(a => a && a.id && !a.quiet);
  const annSent = getJ('annSent');
  if (!annSent) { set.annSent = JSON.stringify(A.map(a => a.id)); log('أول تشغيل: سجّلت', A.length, 'إعلان قديم بدون إرسال'); }
  else {
    const fresh = A.filter(a => annSent.indexOf(a.id) < 0);
    if (fresh.length) {
      const devs = allDevices();
      fresh.slice(0, MAX_ANN).forEach(a => send({ title: a.title, body: String(a.body || '').slice(0, 180), go: a.go || '', id: a.id, tag: a.id, kind: 'ann' }, devs));
      set.annSent = JSON.stringify(annSent.concat(fresh.map(a => a.id)).slice(-300));
    }
  }
  // ردود القسم (كل رد عليه f = بصمة ولي الأمر)
  const R = (fetchJ('data/rudud.json').r || []);
  const rudSent = getJ('rudSent');
  if (!rudSent) set.rudSent = JSON.stringify(R.map(x => x.i).slice(-800));
  else {
    const fresh = R.filter(x => rudSent.indexOf(x.i) < 0), done = {};
    fresh.forEach(x => {
      if (!x.f || done[x.f]) return; done[x.f] = 1;
      const devs = devicesOf(x.f);
      if (!devs.length) { log('رد جديد وولي الأمر ما فعّل الإشعارات', x.f); return; }
      send({ title: 'وصل رد المعلم على استفساركم 📩', body: 'اضغط لعرض الرد في «ردود القسم»', go: 'rudud.html', id: 'rud-' + x.i, tag: 'rud-' + x.f, kind: 'rud' }, devs);
    });
    if (fresh.length) set.rudSent = JSON.stringify(rudSent.concat(fresh.map(x => x.i)).slice(-800));
  }
  set.lastRun = String(Date.now());
  props.setProperties(set);
}

function tick() {
  const b = bh(); if (b.hm < WIN_FROM || b.hm >= WIN_TO) return;
  const lock = LockService.getScriptLock(); if (!lock.tryLock(2000)) return;
  try { run(); } catch (e) { log('خطأ', e.message); } finally { lock.releaseLock(); }
}

// ---------- دوال يدوية ----------
// ينشر قواعد Firestore (maktab/firestore.rules من الموقع المنشور) بدون فتح Firebase Console
function publishRules() {
  const src = UrlFetchApp.fetch(SITE + 'maktab/firestore.rules?t=' + Date.now()).getContentText();
  if (src.indexOf('match /push/') < 0) throw new Error('ملف القواعد ما فيه push');
  const R = `https://firebaserules.googleapis.com/v1/projects/${PROJECT}`;
  const c = UrlFetchApp.fetch(R + '/rulesets', { method: 'post', contentType: 'application/json', headers: hdr(), muteHttpExceptions: true, payload: JSON.stringify({ source: { files: [{ name: 'firestore.rules', content: src }] } }) });
  if (c.getResponseCode() !== 200) throw new Error('ruleset ' + c.getResponseCode() + ' ' + c.getContentText().slice(0, 400));
  const rs = JSON.parse(c.getContentText()).name;
  const u = UrlFetchApp.fetch(R + '/releases/cloud.firestore', { method: 'patch', contentType: 'application/json', headers: hdr(), muteHttpExceptions: true, payload: JSON.stringify({ release: { name: `projects/${PROJECT}/releases/cloud.firestore`, rulesetName: rs } }) });
  if (u.getResponseCode() !== 200) throw new Error('release ' + u.getResponseCode() + ' ' + u.getContentText().slice(0, 400));
  log('القواعد انتشرت ✓', rs);
}
function checkAccess() {
  const who = UrlFetchApp.fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
  log('الحساب:', JSON.parse(who.getContentText()).email);
  log('قراءة Firestore ✓ — الأجهزة المسجّلة:', allDevices().length);
  log('ann.json ✓ —', fetchJ('ann.json').length, 'إعلان | rudud.json ✓ —', (fetchJ('data/rudud.json').r || []).length, 'رد');
}
// يرسل إشعار تجريبي لآخر جهاز فعّل الإشعارات (جوالك لو توك فعّلت)
function testPush() {
  const devs = allDevices().sort((a, b) => (b.at || 0) - (a.at || 0));
  if (!devs.length) { log('ما فيه ولا جهاز مسجّل. فعّل الإشعارات من الموقع أول (الجرس 📢 ← تفعيل الإشعارات).'); return; }
  send({ title: '✓ الإشعارات شغالة', body: 'إشعار تجريبي من موقع قسم التربية الإسلامية', go: '', id: 'test-' + Date.now(), tag: 'test', kind: 'test' }, [devs[0]]);
}
function setupTrigger() {
  stopTrigger();
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(5).create();
  run(); // أول تشغيل يسجّل الموجود بدون إرسال
  log('المؤقت شغال ✓ — كل 5 دقايق، ويرسل فعليًا 6:00ص–9:30م');
}
function stopTrigger() { ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'tick') ScriptApp.deleteTrigger(t); }); }
function runOnceNow() { run(); log('خلصت التشغيلة'); }
