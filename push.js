/* إشعارات حقيقية (Web Push عبر Firebase Cloud Messaging) — نفس طريقة تطبيق التأمين.
   توصل حتى والموقع مسكّر، وعلى الآيفون بشرط: iOS 16.4+ والموقع مضاف للشاشة الرئيسية ومفتوح من الأيقونة.
   الجهاز يحفظ رمزه في Firestore (qism-islami-ibnrushd، مشروع القسم على حساب technoislamic7) بمجموعة push/{hash}: {t: الرمز, at, p: نوع الجهاز, f: [بصمات ردود ولي الأمر]}.
   سكربت قوقل (tools/push/Code.gs) يقرأ ann.json وdata/rudud.json ويرسل.
   الاستخدام: IslPush.box(عنصر, {f: بصمة اختيارية, title, note}) يرسم صندوق التفعيل حسب حالة الجهاز. */
(function () {
  var SRC = (document.currentScript && document.currentScript.src) || location.href;
  var BASE = SRC.replace(/[^\/]*$/, '');
  var CFG = { apiKey: 'AIzaSyAPUshFwJKJ7Un-pCQetMvkJm_CVA_RETk', authDomain: 'qism-islami-ibnrushd.firebaseapp.com', projectId: 'qism-islami-ibnrushd', messagingSenderId: '329984776172', appId: '1:329984776172:web:68636526ea44cc7470d2c9' };
  var FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var DOC = 'https://firestore.googleapis.com/v1/projects/qism-islami-ibnrushd/databases/(default)/documents/push/';
  var ua = navigator.userAgent;
  var isIOS = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  var ok = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;
  var platform = isIOS ? 'iPhone' : /Android/.test(ua) ? (/Samsung/i.test(ua) ? 'Samsung' : 'Android') : 'other';
  var ls = { get: function (k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set: function (k, v) { try { localStorage.setItem(k, v) } catch (e) { } } };
  function fList() { try { return JSON.parse(ls.get('pushF') || '[]') } catch (e) { return [] } }

  function token() {
    return Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-messaging.js')]).then(function (m) {
      var A = m[0], M = m[1];
      return M.isSupported().then(function (s) {
        if (!s) throw new Error('unsupported');
        var app = A.getApps().filter(function (a) { return a.name === 'isl-push' })[0] || A.initializeApp(CFG, 'isl-push');
        return navigator.serviceWorker.register(BASE + 'sw.js').then(function (reg) {
          return navigator.serviceWorker.ready.then(function () {
            return Promise.race([M.getToken(M.getMessaging(app), { serviceWorkerRegistration: reg }), new Promise(function (_, j) { setTimeout(function () { j(new Error('timeout')) }, 25000) })]);
          });
        });
      });
    });
  }
  function hash(s) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) { return Array.from(new Uint8Array(b).slice(0, 16)).map(function (v) { return v.toString(16).padStart(2, '0') }).join('') }) }
  function save(t) {
    var F = fList();
    return hash(t).then(function (id) {
      var body = { fields: { t: { stringValue: t }, at: { integerValue: String(Date.now()) }, p: { stringValue: platform }, f: { arrayValue: { values: F.map(function (x) { return { stringValue: x } }) } } } };
      return fetch(DOC + id + '?key=' + CFG.apiKey, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) {
        if (!r.ok) return r.text().then(function (x) { throw new Error('save ' + r.status + ' ' + x.slice(0, 120)) });
        ls.set('pushTok', t); ls.set('pushSig', t + '|' + F.join(',')); ls.set('pushAt', String(Date.now()));
      });
    });
  }
  function register() {
    return token().catch(function () { return new Promise(function (r) { setTimeout(r, 1500) }).then(token) }).then(function (t) { if (!t) throw new Error('no token'); return save(t) });
  }
  function on() { return ok && Notification.permission === 'granted' && !!ls.get('pushTok') }
  function addF(f) { if (!f) return; var F = fList(); if (F.indexOf(f) < 0) { F.push(f); ls.set('pushF', JSON.stringify(F.slice(-10))) } }
  function enable(f) {
    addF(f);
    return Promise.race([Notification.requestPermission(), new Promise(function (r) { setTimeout(function () { r('timeout') }, 10000) })]).then(function (p) {
      if (p !== 'granted') throw new Error(p);
      return register();
    }).then(function () {
      return navigator.serviceWorker.ready.then(function (r) { r.showNotification('تم تفعيل الإشعارات ✅', { body: f ? 'بيوصلك إشعار أول ما يرد المعلم، وبكل إعلان جديد من القسم بإذن الله.' : 'بيوصلك إشعار بكل إعلان جديد من قسم التربية الإسلامية، حتى والموقع مسكّر.', icon: BASE + 'icons/icon-192.png', badge: BASE + 'icons/icon-192.png', tag: 'notif-on', lang: 'ar', dir: 'rtl' }) }).catch(function () { });
    });
  }
  /* تجديد صامت: لو الإذن موجود والرمز تغيّر أو مرّ أسبوع أو انضافت بصمة رد */
  function refresh() {
    if (!ok || Notification.permission !== 'granted' || (isIOS && !standalone)) return;
    var old = Number(ls.get('pushAt') || 0);
    token().then(function (t) { if (t && (ls.get('pushSig') !== t + '|' + fList().join(',') || Date.now() - old > 7 * 864e5)) return save(t) }).catch(function () { });
  }

  var CSS = '.pbx{margin:0 0 12px;padding:12px 14px;border-radius:18px;background:rgba(233,180,76,.12);border:1px solid rgba(233,180,76,.45);font-size:13px;line-height:1.75;text-align:right}' +
    '.pbx>b{display:block;font-size:14px;margin-bottom:2px}.pbx>small{display:block;opacity:.85}.pbx ol{margin:6px 18px 0 0;padding:0}.pbx li{margin:2px 0}' +
    '.pbx button{margin-top:8px;width:100%;padding:10px;border-radius:14px;border:0;background:#e9b44c;color:#03241a;font:inherit;font-weight:700;cursor:pointer}.pbx button[disabled]{opacity:.6}.pbx .er{color:#ffb4a8;margin-top:4px}';
  function css() { if (document.getElementById('pbxcss')) return; var s = document.createElement('style'); s.id = 'pbxcss'; s.textContent = CSS; document.head.appendChild(s) }

  /* يرسم صندوق التفعيل داخل host حسب حالة الجهاز */
  function box(host, o) {
    o = o || {}; if (!host) return; css();
    var b = host.querySelector('.pbx') || host.insertBefore(document.createElement('div'), host.firstChild);
    b.className = 'pbx';
    var fNew = o.f && fList().indexOf(o.f) < 0;
    if (on() && !fNew && (standalone || !isIOS)) { b.hidden = true; return }
    b.hidden = false;
    var title = o.title || '🔔 فعّل الإشعارات على جوالك';
    if (isIOS && !standalone) {
      b.innerHTML = '<b>' + title + '</b><small>الآيفون ما يرسل إشعارات إلا لما يكون الموقع مضاف للشاشة الرئيسية (مرة وحدة):</small><ol><li>افتح الموقع في <b>Safari</b></li><li>اضغط زر <b>المشاركة</b> ⬆︎</li><li>اختر <b>«إضافة إلى الشاشة الرئيسية»</b> ثم «إضافة»</li><li>افتح الموقع <b>من الأيقونة</b> واضغط «تفعيل الإشعارات»</li></ol>';
      return;
    }
    if (!ok) {
      var iv = (ua.match(/OS (\d+)_(\d+)/) || []).slice(1).join('.');
      b.innerHTML = '<b>🔕 جهازك ما يدعم الإشعارات</b><small>' + (isIOS ? 'الآيفون يحتاج iOS 16.4 أو أحدث' + (iv ? ' (جهازك: ' + iv + ')' : '') + '. حدّثه من الإعدادات ← عام ← تحديث البرنامج.' : 'حدّث المتصفح (Chrome) ثم افتح الموقع من جديد.') + '</small>';
      return;
    }
    if (Notification.permission === 'denied') {
      b.innerHTML = '<b>🔕 الإشعارات مقفلة</b><small>' + (isIOS ? 'الإعدادات ← الإشعارات ← «التربية الإسلامية» ← شغّل «السماح بالإشعارات»، ثم ارجع هنا.' : 'اضغط القفل 🔒 جنب الرابط ← الأذونات ← الإشعارات ← سماح، ثم ارجع هنا.') + '</small>';
      return;
    }
    b.innerHTML = '<b>' + title + '</b><small>' + (o.note || 'يوصلك إشعار بكل إعلان جديد من القسم، حتى والموقع مسكّر.') + '</small><button type="button">تفعيل الإشعارات</button>';
    var btn = b.querySelector('button');
    btn.onclick = function () {
      btn.disabled = true; btn.textContent = 'جاري التفعيل…';
      enable(o.f).then(function () { btn.textContent = '✓ تفعّلت الإشعارات'; setTimeout(function () { box(host, o) }, 1800); if (o.done) o.done() })
        .catch(function (e) {
          var m = String((e && e.message) || e);
          if (m === 'denied' || m === 'default') { box(host, o); return }
          btn.disabled = false; btn.textContent = 'إعادة المحاولة';
          var er = b.querySelector('.er') || b.appendChild(document.createElement('small')); er.className = 'er';
          er.textContent = m === 'timeout' ? 'ما طلعت نافذة السماح؛ جرّب مرة ثانية أو فعّلها من إعدادات الجوال.' : 'تعذّر التفعيل: ' + m.slice(0, 90);
        });
    };
  }

  /* نافذة تطلع تلقائيًا أول ما يفتح الزائر الموقع (طلب طلال 6 ديسمبر): زر التفعيل مباشرة، أو شرح الإضافة للشاشة الرئيسية على الآيفون.
     الآيفون ما يسمح بطلب الإذن بدون ضغطة، فالنافذة فيها الزر. ما تتكرر لمن فعّل أو رفض، و«لاحقًا» تأجلها 3 أيام */
  var AUTO = document.currentScript && document.currentScript.getAttribute('data-auto');
  function autoAsk() {
    if (on() && (standalone || !isIOS)) return;
    if (ok && Notification.permission === 'denied') return;
    if (!ok && !isIOS) return;
    var later = Number(ls.get('pushLater') || 0); if (Date.now() - later < 3 * 864e5) return;
    css();
    var st = document.createElement('style'); st.textContent = '.pask{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center;font-family:inherit;opacity:0;transition:opacity .3s}.pask.on{opacity:1}.pask .paskIn{display:block;width:100%;max-width:460px;margin:0 10px 14px;padding:16px;border-radius:24px;background:linear-gradient(180deg,#0a5b3f,#03241a);color:#f3f7f4;box-shadow:0 10px 40px rgba(0,0,0,.4);transform:translateY(30px);transition:transform .35s}.pask.on .paskIn{transform:none}.pask .pbx{margin:0}.pask .paskLt{display:block;width:100%;margin-top:8px;padding:9px;border:0;background:none;color:#a9c3b7;font:inherit;font-size:13px;cursor:pointer}';
    document.head.appendChild(st);
    var w = document.createElement('div'); w.className = 'pask'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', 'تفعيل الإشعارات');
    w.innerHTML = '<div class="paskIn"><div class="paskH"></div><button type="button" class="paskLt">لاحقًا</button></div>';
    document.body.appendChild(w); requestAnimationFrame(function () { w.classList.add('on') });
    function close() { w.classList.remove('on'); setTimeout(function () { w.remove() }, 350) }
    w.querySelector('.paskLt').onclick = function () { ls.set('pushLater', String(Date.now())); close() };
    w.addEventListener('click', function (e) { if (e.target === w) { ls.set('pushLater', String(Date.now())); close() } });
    box(w.querySelector('.paskH'), { title: '🔔 فعّل إشعارات قسم التربية الإسلامية', note: 'يوصلك إشعار بكل إعلان جديد ورد المعلم على استفسارك، حتى والموقع مسكّر.', done: function () { setTimeout(close, 1500) } });
  }
  if (AUTO) { var go = function () { setTimeout(autoAsk, 2500) }; if (document.readyState === 'complete') go(); else window.addEventListener('load', go) }

  window.IslPush = { box: box, enable: enable, on: on, addF: addF, refresh: refresh, isIOS: isIOS, standalone: standalone, ok: ok };
  if (document.readyState === 'complete') setTimeout(refresh, 3000); else window.addEventListener('load', function () { setTimeout(refresh, 3000) });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh() });
})();
