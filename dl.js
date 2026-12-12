/* تنزيل حقيقي للملفات على الجوال (آيفون وأندرويد والتطبيق المثبّت) — 12 ديسمبر 2026
   - آيفون/آيباد: الملف يُجهَّز مسبقًا ثم يُفتح «المشاركة» بالملف نفسه ← «حفظ في الملفات» (الطريقة الوحيدة اللي تشتغل داخل التطبيق المثبّت).
   - أندرويد والكمبيوتر: blob + download ← ينزل مباشرة في «التنزيلات».
   - أي رابط <a download> أو [data-dl] في الصفحة يمر من هنا تلقائيًا. والصفحات تقدر تنادي qDL(url, name, el) و qDLpre(url). */
(function () {
  if (window.qDL) return;
  var C = {}, P = {};
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function abs(u) { try { return new URL(u, location.href).href } catch (e) { return u } }
  function clean(n, u) {
    n = (n || '').replace(/\s+/g, ' ').trim();
    if (!n) { try { n = decodeURIComponent(new URL(u).pathname.split('/').pop()) } catch (e) { n = 'ملف' } }
    n = n.replace(/[\\/:*?"<>|]/g, '-');
    var ext = (u.split('?')[0].match(/\.([a-z0-9]{2,5})$/i) || [, 'pdf'])[1];
    if (!new RegExp('\\.' + ext + '$', 'i').test(n)) n += '.' + ext;
    return n;
  }
  function mime(n) { return /\.pdf$/i.test(n) ? 'application/pdf' : /\.(jpe?g)$/i.test(n) ? 'image/jpeg' : /\.png$/i.test(n) ? 'image/png' : /\.mp4$/i.test(n) ? 'video/mp4' : /\.docx$/i.test(n) ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : /\.pptx$/i.test(n) ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation' : 'application/octet-stream' }
  function pre(u) {
    u = abs(u);
    if (C[u]) return Promise.resolve(C[u]);
    if (!P[u]) P[u] = fetch(u).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.blob() }).then(function (b) { C[u] = b; return b }, function (e) { delete P[u]; throw e });
    return P[u];
  }
  function say(el, t, keep) { if (!el) return; if (!el.dataset.qold) el.dataset.qold = el.innerHTML; el.textContent = t; clearTimeout(el._qt); if (!keep) el._qt = setTimeout(function () { el.innerHTML = el.dataset.qold; delete el.dataset.qold }, 4000) }
  function save(u, name, el, b) {
    var f = null; try { f = new File([b], name, { type: b.type && b.type !== 'application/octet-stream' ? b.type : mime(name) }) } catch (e) { }
    if (ios && f && navigator.canShare && navigator.canShare({ files: [f] })) {
      return navigator.share({ files: [f], title: name }).then(function () { say(el, 'تم ✓') }, function (e) {
        if (e && e.name === 'AbortError') { say(el, 'اختر «حفظ في الملفات» لتنزيله'); return }
        say(el, '📥 الملف جاهز، اضغط مرة ثانية', true);
      });
    }
    var bu = URL.createObjectURL(new Blob([b], { type: f ? f.type : mime(name) })), a = document.createElement('a');
    a.href = bu; a.download = name; a.rel = 'noopener'; a.style.display = 'none'; a.setAttribute('data-qdl-skip', '1');
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(bu) }, 60000);
    say(el, ios ? 'تم ✓ تلقاه في «الملفات» ← التنزيلات' : 'تم التنزيل ✓ تلقاه في «التنزيلات»');
    return Promise.resolve();
  }
  window.qDLpre = function (u) { pre(u).catch(function () { }) };
  window.qDL = function (u, name, el) {
    u = abs(u); name = clean(name, u);
    if (C[u]) return save(u, name, el, C[u]);          // جاهز: نفتح المشاركة فورًا وهي ضغطة المستخدم نفسها
    say(el, 'جارٍ تجهيز الملف…', true);
    return pre(u).then(function (b) { return save(u, name, el, b) }).catch(function () { say(el, 'افتحه وحمّله من المتصفح'); window.open(u, '_blank', 'noopener') });
  };
  function target(e) {
    var a = e.target && e.target.closest && e.target.closest('a[download],[data-dl],a[data-act="dlpdf"]');
    if (!a || a.hasAttribute('data-qdl-skip')) return null;
    var h = a.getAttribute('data-dl') || (a.getAttribute('data-act') === 'dlpdf' && a.getAttribute('data-arg')) || a.getAttribute('href');
    if (!h || /^(blob:|data:|#|javascript:)/i.test(h)) return null;
    try { if (new URL(h, location.href).origin !== location.origin) return null } catch (x) { return null }
    return { a: a, h: h };
  }
  // نبدأ نجيب الملف أول ما يلمس الزر، عشان يكون جاهز لحظة الضغط
  ['pointerdown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, function (e) { var t = target(e); if (t) window.qDLpre(t.h) }, { capture: true, passive: true }) });
  document.addEventListener('click', function (e) {
    var t = target(e); if (!t || e.metaKey || e.ctrlKey) return;
    e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    var n = t.a.getAttribute('download') || t.a.getAttribute('data-name') || t.a.getAttribute('data-t') || '';
    window.qDL(t.h, n, t.a);
  }, true);
})();
